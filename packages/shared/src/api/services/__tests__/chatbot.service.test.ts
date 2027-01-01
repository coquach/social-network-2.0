import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const onPolicyFailure = vi.hoisted(() => vi.fn());
const clientState = vi.hoisted(() => ({
  token: 'test-token' as string | null,
  customFetch: undefined as
    | ((url: string, init?: RequestInit) => Promise<Response>)
    | undefined,
}));

vi.mock('../../client', () => ({
  getApiClient: () => ({
    getAxiosInstance: () => ({ defaults: { baseURL: 'https://api.example.com' } }),
    getToken: async () => clientState.token,
    getFetch: () => clientState.customFetch,
    onPolicyFailure,
  }),
}));

import { chatbotService } from '../chatbot.service';

const SSE_BODY =
  'data: {"reply":"hi","conversationId":"c1","sources":[],"suggestedActions":[]}\n\n';

const capturedRequests: Array<{ url: string; init?: RequestInit }> = [];

const collectStream = async (
  input: Parameters<typeof chatbotService.streamRespond>[0],
  options?: Parameters<typeof chatbotService.streamRespond>[1],
) => {
  const chunks = [];
  for await (const chunk of chatbotService.streamRespond(input, options)) {
    chunks.push(chunk);
  }
  return chunks;
};

describe('chatbotService.streamRespond surface serialization', () => {
  beforeEach(() => {
    onPolicyFailure.mockClear();
    clientState.token = 'test-token';
    clientState.customFetch = undefined;
    capturedRequests.length = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        capturedRequests.push({ url, init });
        return new Response(SSE_BODY, {
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('serializes surface with the AI service "screen" key', async () => {
    await collectStream({ message: 'hello', surface: { screen: 'feed' } });

    expect(capturedRequests[0].url).toBe(
      'https://api.example.com/assistant/respond-stream',
    );
    expect(JSON.parse(String(capturedRequests[0].init?.body))).toEqual({
      message: 'hello',
      surface: { screen: 'feed' },
    });
  });

  it('preserves entityId and metadata alongside the surface key', async () => {
    await collectStream({
      message: 'hello',
      surface: {
        screen: 'post_detail',
        entityId: 'post_1',
        metadata: { role: 'admin' },
      },
    });

    expect(JSON.parse(String(capturedRequests[0].init?.body))).toEqual({
      message: 'hello',
      surface: {
        screen: 'post_detail',
        entityId: 'post_1',
        metadata: { role: 'admin' },
      },
    });
  });

  it('drops entityId and metadata when undefined', async () => {
    await collectStream({ message: 'hello', surface: { screen: 'feed' } });

    expect(JSON.parse(String(capturedRequests[0].init?.body))).toEqual({
      message: 'hello',
      surface: { screen: 'feed' },
    });
  });

  it('omits the surface param entirely when not provided', async () => {
    await collectStream({ message: 'hello' });

    expect(JSON.parse(String(capturedRequests[0].init?.body))).toEqual({
      message: 'hello',
    });
  });

  it.each(['web', 'XHR fallback'])('ignores the gateway thinking event on %s', async (transport) => {
    const body = 'event: status\ndata: {"phase":"thinking"}\n\n' + SSE_BODY;
    if (transport === 'web') {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(body, {
        headers: { 'Content-Type': 'text/event-stream' },
      })));
    } else {
      vi.stubGlobal('navigator', { product: 'ReactNative' });
      vi.stubGlobal('XMLHttpRequest', class {
        onreadystatechange?: () => void;
        status = 200;
        readyState = 4;
        responseText = body;
        open() {}
        setRequestHeader() {}
        send() { this.onreadystatechange?.(); }
      });
    }

    const chunks = await collectStream({ message: 'hello' });
    expect(chunks.map((chunk) => chunk.reply)).toEqual(['hi']);
  });

  it('rejects stream error payloads instead of appending undefined to the reply', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return new Response(
          'data: {"error":{"message":"Assistant unavailable"}}\n\n',
          { headers: { 'Content-Type': 'text/event-stream' } },
        );
      }),
    );

    await expect(collectStream({ message: 'hello' })).rejects.toThrow(
      'Assistant unavailable',
    );
  });

  it('rejects chunks without a reply field', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return new Response('data: {"status":"done"}\n\n', {
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }),
    );

    await expect(collectStream({ message: 'hello' })).rejects.toThrow(
      'invalid assistant response',
    );
  });

  it.each(['web', 'native'])('reports a JSON policy error before opening the %s stream', async (platform) => {
    const body = {
      code: 'POLICY_ACCEPTANCE_REQUIRED',
      requiredPolicies: [{ type: 'ai_chat_disclaimer', version: '1.0', acceptedAt: null }],
    };
    if (platform === 'web') {
      vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status: 403 })));
    } else {
      vi.stubGlobal('navigator', { product: 'ReactNative' });
      vi.stubGlobal('XMLHttpRequest', class {
        onreadystatechange?: () => void;
        status = 403;
        readyState = 4;
        responseText = JSON.stringify(body);
        open() {}
        setRequestHeader() {}
        send() { this.onreadystatechange?.(); }
        abort() {}
      });
    }
    await expect(collectStream({ message: 'hello' })).rejects.toThrow('403');
    expect(onPolicyFailure).toHaveBeenCalledExactlyOnceWith(403, body, true);
  });

  it('uses injected streaming fetch on React Native and yields incremental chunks', async () => {
    vi.stubGlobal('navigator', { product: 'ReactNative' });

    const encoder = new TextEncoder();
    const customFetch = vi.fn(async (url: string, init?: RequestInit) => {
      capturedRequests.push({ url, init });
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            encoder.encode(
              'data: {"reply":"Xin ","conversationId":"c1","sources":[],"suggestedActions":[]}\r\n',
            ),
          );
          controller.enqueue(
            encoder.encode(
              'data:{"reply":"chào","conversationId":"c1","sources":[],"suggestedActions":[]}',
            ),
          );
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    });

    clientState.customFetch = customFetch;

    const chunks = await collectStream({ message: 'hello' });

    expect(customFetch).toHaveBeenCalledTimes(1);
    expect(chunks.map((c) => c.reply)).toEqual(['Xin ', 'chào']);
  });

  it('omits Authorization header when auth token is null', async () => {
    clientState.token = null;

    await collectStream({ message: 'hello' });

    const headers = capturedRequests[0].init?.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
  });

  it('aborts fetch stream via AbortSignal without invoking onPolicyFailure', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      collectStream({ message: 'hello' }, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(onPolicyFailure).not.toHaveBeenCalled();
  });

  it('treats mid-flight fetch rejection while signal is aborted as AbortError without onPolicyFailure', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        controller.abort();
        throw new TypeError('network request aborted');
      }),
    );

    await expect(
      collectStream({ message: 'hello' }, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(onPolicyFailure).not.toHaveBeenCalled();
  });

  it('cancels reader and throws AbortError when aborted mid-stream', async () => {
    const controller = new AbortController();
    const encoder = new TextEncoder();
    const cancel = vi.fn(async () => undefined);
    const releaseLock = vi.fn();
    let readCount = 0;

    clientState.customFetch = vi.fn(async () => {
      return {
        ok: true,
        status: 200,
        text: async () => '',
        body: {
          getReader: () => ({
            read: async () => {
              readCount += 1;
              if (readCount === 1) {
                return {
                  done: false,
                  value: encoder.encode(
                    'data: {"reply":"part-1","conversationId":"c1","sources":[],"suggestedActions":[]}\n\n',
                  ),
                };
              }
              return await new Promise<{ done: boolean; value?: Uint8Array }>((resolve) => {
                cancel.mockImplementationOnce(async () => {
                  resolve({ done: true });
                });
              });
            },
            cancel,
            releaseLock,
          }),
        },
      } as unknown as Response;
    });

    const received: string[] = [];
    await expect(async () => {
      for await (const chunk of chatbotService.streamRespond(
        { message: 'hello' },
        { signal: controller.signal },
      )) {
        received.push(chunk.reply);
        controller.abort();
      }
    }).rejects.toMatchObject({ name: 'AbortError' });

    expect(received).toEqual(['part-1']);
    expect(cancel).toHaveBeenCalled();
    expect(releaseLock).toHaveBeenCalledTimes(1);
    expect(onPolicyFailure).not.toHaveBeenCalled();
  });

  it('cancels reader when consumer breaks out of stream early', async () => {
    const encoder = new TextEncoder();
    const cancel = vi.fn(async () => undefined);
    const releaseLock = vi.fn();

    clientState.customFetch = vi.fn(async () => {
      return {
        ok: true,
        status: 200,
        text: async () => '',
        body: {
          getReader: () => ({
            read: async () => ({
              done: false,
              value: encoder.encode(
                'data: {"reply":"chunk","conversationId":"c1","sources":[],"suggestedActions":[]}\n\n',
              ),
            }),
            cancel,
            releaseLock,
          }),
        },
      } as unknown as Response;
    });

    for await (const chunk of chatbotService.streamRespond({ message: 'hello' })) {
      expect(chunk.reply).toBe('chunk');
      break;
    }

    expect(cancel).toHaveBeenCalledTimes(1);
    expect(releaseLock).toHaveBeenCalledTimes(1);
  });

  it('aborts XHR fallback mid-stream without invoking onPolicyFailure', async () => {
    vi.stubGlobal('navigator', { product: 'ReactNative' });
    const controller = new AbortController();
    const abortSpy = vi.fn();

    vi.stubGlobal(
      'XMLHttpRequest',
      class {
        onreadystatechange?: () => void;
        onabort?: () => void;
        status = 200;
        readyState = 3;
        responseText = '';
        open() {}
        setRequestHeader() {}
        send() {
          this.responseText =
            'data: {"reply":"part-1","conversationId":"c1","sources":[],"suggestedActions":[]}\n\n';
          this.onreadystatechange?.();
        }
        abort() {
          abortSpy();
          this.onabort?.();
        }
      },
    );

    const received: string[] = [];
    await expect(async () => {
      for await (const chunk of chatbotService.streamRespond(
        { message: 'hello' },
        { signal: controller.signal },
      )) {
        received.push(chunk.reply);
        controller.abort();
      }
    }).rejects.toMatchObject({ name: 'AbortError' });

    expect(received).toEqual(['part-1']);
    expect(abortSpy).toHaveBeenCalledTimes(1);
    expect(onPolicyFailure).not.toHaveBeenCalled();
  });
});
