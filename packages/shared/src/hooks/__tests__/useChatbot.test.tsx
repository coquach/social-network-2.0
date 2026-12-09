/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider, type InfiniteData } from '@tanstack/react-query';
import React from 'react';
import { useAssistantChatSession } from '../useChatbot';
import { chatbotService } from '../../api/services/chatbot.service';
import { queryKeys } from '../query-keys';
import type { AssistantRespondDataDTO, ChatbotHistoryPageDTO } from '../../types';

vi.mock('../../api/services/chatbot.service', () => ({
  chatbotService: {
    streamRespond: vi.fn(),
    getHistory: vi.fn().mockResolvedValue({ data: [], nextCursor: null, hasNextPage: false }),
    getConversations: vi.fn().mockResolvedValue([]),
    clearHistory: vi.fn(),
  },
}));

const createHarness = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
};

const makeChunk = (
  reply: string,
  conversationId = 'conv-1',
): AssistantRespondDataDTO => ({
  reply,
  conversationId,
  sources: [],
  suggestedActions: [],
});

describe('useAssistantChatSession streaming lifecycle & abort', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rolls back optimistic messages and sets error on pre-chunk failure', async () => {
    vi.mocked(chatbotService.streamRespond).mockImplementationOnce(async function* () {
      throw new Error('Network down');
    });

    const { queryClient, wrapper } = createHarness();
    const { result } = renderHook(
      () => useAssistantChatSession('user-1', { conversationId: 'conv-1', enabled: true }),
      { wrapper },
    );

    let sent = true;
    await act(async () => {
      sent = await result.current.sendMessage('hello');
    });

    expect(sent).toBe(false);
    expect(result.current.error?.message).toBe('Network down');
    const cached = queryClient.getQueryData<InfiniteData<ChatbotHistoryPageDTO>>(
      queryKeys.chatbot.history('user-1', 20, 'conv-1'),
    );
    expect(cached?.pages[0].data).toEqual([]);
  });

  it('preserves partial reply and migrates new draft cache when aborted after first chunk', async () => {
    let capturedSignal: AbortSignal | undefined;
    let releaseSecondChunk: (() => void) | null = null;

    vi.mocked(chatbotService.streamRespond).mockImplementationOnce(async function* (
      _input,
      options,
    ) {
      capturedSignal = options?.signal;
      yield makeChunk('Xin chào ', 'conv-created');
      await new Promise<void>((resolve, reject) => {
        releaseSecondChunk = resolve;
        options?.signal?.addEventListener('abort', () => {
          const err = new Error('Stream aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });

    const onConversationCreated = vi.fn();
    const { queryClient, wrapper } = createHarness();
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useAssistantChatSession('user-1', {
          conversationId: 'new',
          enabled,
          onConversationCreated,
        }),
      { wrapper, initialProps: { enabled: true } },
    );

    let sendPromise!: Promise<boolean>;
    act(() => {
      sendPromise = result.current.sendMessage('hi');
    });

    // Wait for first chunk to be processed
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // Closing the sheet (enabled -> false) aborts the active stream
    rerender({ enabled: false });

    let sent = false;
    await act(async () => {
      sent = await sendPromise;
    });

    expect(capturedSignal?.aborted).toBe(true);
    expect(sent).toBe(true);
    expect(result.current.error).toBeNull();
    expect(onConversationCreated).toHaveBeenCalledWith('conv-created');

    // Draft 'new' cache removed, migrated to 'conv-created' with isPending: false
    expect(
      queryClient.getQueryData(queryKeys.chatbot.history('user-1', 20, 'new')),
    ).toBeUndefined();
    const migrated = queryClient.getQueryData<InfiniteData<ChatbotHistoryPageDTO>>(
      queryKeys.chatbot.history('user-1', 20, 'conv-created'),
    );
    expect(migrated?.pages[0].data[0].content).toBe('Xin chào ');
    expect(migrated?.pages[0].data[0].metadata?.isPending).toBe(false);
    expect(releaseSecondChunk).not.toBeNull();
  });

  it('aborts and does not call onConversationCreated when user switches to another thread mid-stream', async () => {
    vi.mocked(chatbotService.streamRespond).mockImplementationOnce(async function* (
      _input,
      options,
    ) {
      yield makeChunk('Partial ', 'conv-created');
      await new Promise<void>((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => {
          const err = new Error('Stream aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });

    const onConversationCreated = vi.fn();
    const { queryClient, wrapper } = createHarness();
    const { result, rerender } = renderHook(
      ({ conversationId }: { conversationId: string }) =>
        useAssistantChatSession('user-1', {
          conversationId,
          enabled: true,
          onConversationCreated,
        }),
      { wrapper, initialProps: { conversationId: 'new' } },
    );

    let sendPromise!: Promise<boolean>;
    act(() => {
      sendPromise = result.current.sendMessage('hi');
    });

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    // User switches to another thread mid-stream
    rerender({ conversationId: 'conv-other' });

    await act(async () => {
      await sendPromise;
    });

    // Migrated cache without yanking the user back from 'conv-other'
    expect(onConversationCreated).not.toHaveBeenCalled();
    const migrated = queryClient.getQueryData<InfiniteData<ChatbotHistoryPageDTO>>(
      queryKeys.chatbot.history('user-1', 20, 'conv-created'),
    );
    expect(migrated?.pages[0].data[0].content).toBe('Partial ');
  });

  it('rolls back cleanly without setting error when aborted before first chunk', async () => {
    vi.mocked(chatbotService.streamRespond).mockImplementationOnce(async function* (
      _input,
      options,
    ) {
      await new Promise<void>((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => {
          const err = new Error('Stream aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
      yield makeChunk('never');
    });

    const { queryClient, wrapper } = createHarness();
    const { result, unmount } = renderHook(
      () => useAssistantChatSession('user-1', { conversationId: 'conv-1', enabled: true }),
      { wrapper },
    );

    let sendPromise!: Promise<boolean>;
    act(() => {
      sendPromise = result.current.sendMessage('hello');
    });

    unmount();

    let sent = true;
    await act(async () => {
      sent = await sendPromise;
    });

    expect(sent).toBe(false);
    const cached = queryClient.getQueryData<InfiniteData<ChatbotHistoryPageDTO>>(
      queryKeys.chatbot.history('user-1', 20, 'conv-1'),
    );
    expect(cached?.pages[0].data).toEqual([]);
  });

  it('generates a valid UUID v4 clientMessageId even when crypto.randomUUID is unavailable', async () => {
    const originalCrypto = globalThis.crypto;
    vi.stubGlobal('crypto', undefined);
    try {
      vi.mocked(chatbotService.streamRespond).mockImplementationOnce(async function* () {
        yield makeChunk('ok', 'conv-1');
      });

      const { wrapper } = createHarness();
      const { result } = renderHook(
        () => useAssistantChatSession('user-1', { conversationId: 'conv-1', enabled: true }),
        { wrapper },
      );

      await act(async () => {
        await result.current.sendMessage('hello');
      });

      const callInput = vi.mocked(chatbotService.streamRespond).mock.calls[0]?.[0];
      expect(callInput?.clientMessageId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    } finally {
      vi.stubGlobal('crypto', originalCrypto);
    }
  });

  it('generates a valid UUID v4 clientMessageId via crypto.getRandomValues when randomUUID is missing', async () => {
    const originalCrypto = globalThis.crypto;
    const getRandomValues = vi.fn((arr: Uint8Array) =>
      originalCrypto.getRandomValues(arr),
    );
    vi.stubGlobal('crypto', { getRandomValues });
    try {
      vi.mocked(chatbotService.streamRespond).mockImplementationOnce(async function* () {
        yield makeChunk('ok', 'conv-1');
      });

      const { wrapper } = createHarness();
      const { result } = renderHook(
        () => useAssistantChatSession('user-1', { conversationId: 'conv-1', enabled: true }),
        { wrapper },
      );

      await act(async () => {
        await result.current.sendMessage('hello');
      });

      expect(getRandomValues).toHaveBeenCalledTimes(1);
      const callInput = vi.mocked(chatbotService.streamRespond).mock.calls[0]?.[0];
      expect(callInput?.clientMessageId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    } finally {
      vi.stubGlobal('crypto', originalCrypto);
    }
  });
});
