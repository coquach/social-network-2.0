/**
 * Chatbot Service
 * Platform-agnostic chatbot/assistant API operations
 */

import { getApiClient } from '../client';
import type { ApiFetchFn } from '../client';
import type {
  AssistantConversationDTO,
  AssistantConversationListDataDTO,
  AssistantMessageInput,
  AssistantRespondDataDTO,
  ChatbotClearHistoryResultDTO,
  ChatbotHistoryPageDTO,
  ChatbotHistoryQuery,
  ChatbotHistoryMessageDTO,
  ExecuteActionInputDTO,
  ExecuteActionResultDTO,
} from '../../types';

type ChatbotHistoryMessageRaw = {
  id: string;
  conversation_id?: string;
  conversationId?: string;
  user_id?: string;
  userId?: string;
  role: string;
  content: string;
  intent?: string | null;
  sources?: ChatbotHistoryMessageDTO['sources'];
  metadata?: Record<string, unknown>;
  created_at?: string;
  createdAt?: string;
};

type ChatbotHistoryPageRaw = {
  items: ChatbotHistoryMessageRaw[];
  next_cursor_created_at?: string | null;
  nextCursorCreatedAt?: string | null;
  next_cursor_id?: string | null;
  nextCursorId?: string | null;
  has_more?: boolean;
  hasMore?: boolean;
};

type ChatbotClearHistoryResultRaw = {
  deleted_count?: number;
  deletedCount?: number;
  session_cleared?: boolean;
  sessionCleared?: boolean;
};

const HISTORY_CURSOR_SEPARATOR = '::';

const encodeHistoryCursor = (
  createdAt: string,
  id: string
): string => {
  return `${encodeURIComponent(createdAt)}${HISTORY_CURSOR_SEPARATOR}${encodeURIComponent(id)}`;
};

const decodeHistoryCursor = (
  cursor: string
): { beforeCreatedAt: string; beforeId: string } | null => {
  const [createdAt, id] = cursor.split(HISTORY_CURSOR_SEPARATOR);
  if (!createdAt || !id) {
    return null;
  }

  return {
    beforeCreatedAt: decodeURIComponent(createdAt),
    beforeId: decodeURIComponent(id),
  };
};

const normalizeHistoryMessage = (
  item: ChatbotHistoryMessageRaw
): ChatbotHistoryMessageDTO => ({
  id: item.id,
  conversationId: item.conversationId ?? item.conversation_id ?? '',
  userId: item.userId ?? item.user_id ?? '',
  role: item.role,
  content: item.content,
  intent: item.intent ?? null,
  sources: item.sources ?? [],
  metadata: item.metadata ?? {},
  createdAt: item.createdAt ?? item.created_at ?? '',
});

const normalizeHistoryPage = (
  payload: ChatbotHistoryPageRaw
): ChatbotHistoryPageDTO => ({
  data: (payload.items ?? []).map(normalizeHistoryMessage),
  nextCursor:
    (payload.nextCursorCreatedAt ?? payload.next_cursor_created_at) &&
    (payload.nextCursorId ?? payload.next_cursor_id)
      ? encodeHistoryCursor(
          payload.nextCursorCreatedAt ?? payload.next_cursor_created_at ?? '',
          payload.nextCursorId ?? payload.next_cursor_id ?? '',
        )
      : null,
  hasNextPage: payload.hasMore ?? payload.has_more ?? false,
});

const normalizeClearHistory = (
  payload: ChatbotClearHistoryResultRaw
): ChatbotClearHistoryResultDTO => ({
  deletedCount: payload.deletedCount ?? payload.deleted_count ?? 0,
  sessionCleared: payload.sessionCleared ?? payload.session_cleared ?? false,
});

const normalizeConversationItem = (item: any): AssistantConversationDTO => ({
  id: item?.id ?? '',
  userId: item?.userId ?? item?.user_id ?? '',
  title: item?.title ?? null,
  status: item?.status ?? 'active',
  turnCount: item?.turnCount ?? item?.turn_count ?? 0,
  createdAt: item?.createdAt ?? item?.created_at ?? '',
  updatedAt: item?.updatedAt ?? item?.updated_at ?? item?.createdAt ?? item?.created_at ?? '',
  lastMessageAt: item?.lastMessageAt ?? item?.last_message_at ?? null,
  messageCount: item?.messageCount ?? item?.message_count,
});

const normalizeStreamChunk = (value: unknown): AssistantRespondDataDTO | null => {
  if (
    value &&
    typeof value === 'object' &&
    'reply' in value &&
    typeof value.reply === 'string'
  ) {
    return value as AssistantRespondDataDTO;
  }

  if (
    value &&
    typeof value === 'object' &&
    'error' in value &&
    typeof value.error === 'object' &&
    value.error &&
    'message' in value.error &&
    typeof value.error.message === 'string'
  ) {
    throw new Error(value.error.message);
  }

  if (
    value &&
    typeof value === 'object' &&
    'message' in value &&
    typeof value.message === 'string'
  ) {
    throw new Error(value.message);
  }

  // The gateway emits this status event before the first reply chunk.
  if (value && typeof value === 'object' && 'phase' in value && value.phase === 'thinking') {
    return null;
  }

  throw new Error('Chat stream returned an invalid assistant response');
};

function parseStreamError(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

export interface StreamRespondOptions {
  signal?: AbortSignal;
}

function createAbortError(): Error {
  const error = new Error('Stream aborted');
  error.name = 'AbortError';
  return error;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function extractSseDataPayload(rawLine: string): string | null {
  const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
  if (!line.startsWith('data:')) {
    return null;
  }
  const payload = line.slice(5).trim();
  if (!payload || payload === '[DONE]') {
    return null;
  }
  return payload;
}

export const chatbotService = {
  /**
   * Stream response from assistant/chatbot
   */
  async *streamRespond(
    data: AssistantMessageInput,
    options?: StreamRespondOptions,
  ): AsyncGenerator<AssistantRespondDataDTO> {
    const signal = options?.signal;
    if (signal?.aborted) {
      throw createAbortError();
    }

    const client = getApiClient();
    const axiosInstance = client.getAxiosInstance();
    const baseURL = axiosInstance.defaults.baseURL?.replace(/\/+$/, '');
    const onPolicyFailure = client.onPolicyFailure;
    const customFetch = client.getFetch?.();

    const token = await client.getToken();
    if (signal?.aborted) {
      throw createAbortError();
    }

    const url = `${baseURL}/assistant/respond-stream`;
    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': '1',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const requestBody = {
      message: data.message,
      clientMessageId: data.clientMessageId,
      conversationId: data.conversationId,
      surface: data.surface
        ? {
          screen: data.surface.screen,
          entityId: data.surface.entityId,
          metadata: data.surface.metadata,
        }
        : undefined,
    };

    const isReactNative =
      typeof navigator !== 'undefined' &&
      (navigator as { product?: string }).product === 'ReactNative';
    const useFetchStream =
      Boolean(customFetch) ||
      (typeof ReadableStream !== 'undefined' && !isReactNative);

    // Fallback: Use XMLHttpRequest when no streaming fetch (e.g. expo/fetch) or ReadableStream is available
    if (!useFetchStream) {
      const XHR = (globalThis as any).XMLHttpRequest;
      const xhr = new XHR();
      xhr.open('POST', url, true);
      for (const [key, value] of Object.entries(headers)) {
        xhr.setRequestHeader(key, value);
      }

      let lastIndex = 0;
      let buffer = '';

      const queue: string[] = [];
      let resolveNext: (() => void) | null = null;
      let isDone = false;
      let streamError: unknown = null;

      const wakeUp = () => {
        if (resolveNext) {
          resolveNext();
          resolveNext = null;
        }
      };

      const enqueueLine = (rawLine: string) => {
        const jsonStr = extractSseDataPayload(rawLine);
        if (jsonStr) {
          queue.push(jsonStr);
          wakeUp();
        }
      };

      const onAbort = () => {
        if (isDone) return;
        streamError = createAbortError();
        isDone = true;
        xhr.abort();
        wakeUp();
      };

      signal?.addEventListener('abort', onAbort, { once: true });

      xhr.onreadystatechange = () => {
        if (xhr.readyState === 3 || xhr.readyState === 4) {
          const currentText = xhr.responseText || '';
          const newText = currentText.substring(lastIndex);
          lastIndex = currentText.length;
          const isOkStatus = xhr.status >= 200 && xhr.status < 300;

          if (newText && isOkStatus) {
            buffer += newText;
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
              enqueueLine(line);
            }
          }

          if (xhr.readyState === 4) {
            if (isOkStatus && buffer) {
              enqueueLine(buffer);
              buffer = '';
            }
            if (!isDone) {
              isDone = true;
              if (!isOkStatus) {
                onPolicyFailure?.(xhr.status, parseStreamError(currentText), true);
                streamError = new Error(`Chat stream failed: ${xhr.status}`);
              }
              wakeUp();
            }
          }
        }
      };

      xhr.onerror = () => {
        if (isDone) return;
        onPolicyFailure?.(0, undefined, true);
        streamError = new Error('Network error during stream');
        isDone = true;
        wakeUp();
      };

      xhr.ontimeout = () => {
        if (isDone) return;
        onPolicyFailure?.(0, undefined, true);
        streamError = new Error('Stream request timed out');
        isDone = true;
        wakeUp();
      };

      xhr.onabort = () => {
        if (isDone) return;
        streamError = createAbortError();
        isDone = true;
        wakeUp();
      };

      xhr.send(JSON.stringify(requestBody));

      try {
        while (true) {
          if (signal?.aborted) {
            throw createAbortError();
          }
          if (queue.length > 0) {
            const jsonStr = queue.shift()!;
            let parsed: unknown;
            try {
              parsed = JSON.parse(jsonStr);
            } catch (e) {
              console.error('[chatbotService] Failed to parse SSE chunk:', e);
              continue;
            }
            const chunk = normalizeStreamChunk(parsed);
            if (chunk) {
              yield chunk;
            }
          } else if (isDone) {
            if (streamError) throw streamError;
            break;
          } else {
            await new Promise<void>(resolve => { resolveNext = resolve; });
          }
        }
      } finally {
        signal?.removeEventListener('abort', onAbort);
        if (!isDone) {
          isDone = true;
          xhr.abort();
        }
      }
      return;
    }

    // Unified streaming path: Web `fetch` or injected `expo/fetch` with ReadableStream
    const fetchImpl: ApiFetchFn =
      customFetch ?? (globalThis.fetch as unknown as ApiFetchFn);

    const response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(requestBody),
      signal,
    }).catch((error: unknown) => {
      if (signal?.aborted || isAbortError(error)) {
        throw createAbortError();
      }
      onPolicyFailure?.(0, undefined, true);
      throw error;
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      onPolicyFailure?.(response.status, parseStreamError(errorText), true);
      throw new Error(`Chat stream failed: ${response.status} ${errorText}`);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('ReadableStream not supported by this platform');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    const parseSseLine = (rawLine: string): AssistantRespondDataDTO | null => {
      const jsonStr = extractSseDataPayload(rawLine);
      if (!jsonStr) return null;
      let parsed: unknown;
      try {
        parsed = JSON.parse(jsonStr);
      } catch (e) {
        console.error('[chatbotService] Failed to parse SSE chunk:', e);
        return null;
      }
      return normalizeStreamChunk(parsed);
    };

    let streamCompleted = false;
    const onStreamAbort = () => {
      void reader.cancel?.().catch(() => undefined);
    };
    signal?.addEventListener('abort', onStreamAbort, { once: true });

    try {
      while (true) {
        if (signal?.aborted) {
          throw createAbortError();
        }

        let readResult: { done: boolean; value?: Uint8Array };
        try {
          readResult = await reader.read();
        } catch (error) {
          if (signal?.aborted || isAbortError(error)) {
            throw createAbortError();
          }
          throw error;
        }

        const { done, value } = readResult;
        if (done) {
          streamCompleted = true;
          if (signal?.aborted) {
            throw createAbortError();
          }
          buffer += decoder.decode();
          if (buffer) {
            for (const trailingLine of buffer.split('\n')) {
              const chunk = parseSseLine(trailingLine);
              if (chunk) {
                yield chunk;
              }
            }
          }
          break;
        }

        if (value) {
          buffer += decoder.decode(value, { stream: true });
        }
        const lines = buffer.split('\n');

        // Keep the last partial line in buffer
        buffer = lines.pop() || '';

        for (const line of lines) {
          const chunk = parseSseLine(line);
          if (chunk) {
            yield chunk;
          }
        }
      }
    } finally {
      signal?.removeEventListener('abort', onStreamAbort);
      if (!streamCompleted) {
        await reader.cancel?.().catch(() => undefined);
      }
      reader.releaseLock();
    }
  },

  /**
   * Get assistant chat history for a user
   */
  async getHistory(
    _userId: string,
    query?: ChatbotHistoryQuery
  ): Promise<ChatbotHistoryPageDTO> {
    const params: Record<string, string | number> = {};
    if (query?.limit) params.page_size = query.limit;
    if (query?.conversationId) params.conversation_id = query.conversationId;

    if (query?.cursor) {
      const decodedCursor = decodeHistoryCursor(query.cursor);
      if (decodedCursor) {
        params.before_created_at = decodedCursor.beforeCreatedAt;
        params.before_id = decodedCursor.beforeId;
      }
    }

    const response = await getApiClient().get<ChatbotHistoryPageRaw>(
      `/assistant/chat-history/me`,
      { params },
    );

    return normalizeHistoryPage(response);
  },

  /**
   * Get list of conversations for current user (up to 20)
   */
  async getConversations(query?: { limit?: number }): Promise<AssistantConversationListDataDTO> {
    const params: Record<string, number> = {};
    if (query?.limit) params.limit = query.limit;
    const response = await getApiClient().get<any>(
      `/assistant/conversations/me`,
      { params }
    );
    const data = response?.data ?? response;
    const rawItems = Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data)
      ? data
      : Array.isArray(response?.items)
      ? response.items
      : [];
    return {
      items: rawItems.map(normalizeConversationItem),
      total: data?.total ?? response?.total ?? rawItems.length,
      maxLimit: data?.maxLimit ?? data?.max_limit ?? response?.max_limit ?? 20,
    };
  },

  /**
   * Create a new conversation session
   */
  async createConversation(title?: string): Promise<AssistantConversationDTO> {
    const response = await getApiClient().post<any>(
      `/assistant/conversations/me`,
      { title }
    );
    const data = response?.data ?? response;
    return normalizeConversationItem(data);
  },

  /**
   * Delete a specific conversation session
   */
  async deleteConversation(conversationId: string): Promise<boolean> {
    const response = await getApiClient().delete<any>(
      `/assistant/conversations/me/${encodeURIComponent(conversationId)}`
    );
    const data = response?.data ?? response;
    return data?.deleted ?? true;
  },

  /**
   * Clear assistant chat history for a user
   */
  async clearHistory(_userId: string): Promise<ChatbotClearHistoryResultDTO> {
    const response = await getApiClient().delete<ChatbotClearHistoryResultRaw>(
      `/assistant/chat-history/me`,
    );

    return normalizeClearHistory(response);
  },

  /**
   * Record click telemetry on an assistant suggested action button
   */
  async recordActionClick(actionId: string, destinationId: string): Promise<boolean> {
    try {
      const response = await getApiClient().post<{ success: boolean }>(
        `/assistant/actions/click`,
        { actionId, destinationId },
      );
      return response.success ?? true;
    } catch {
      return false;
    }
  },

  /**
   * Execute a user-confirmed write action with idempotency protection
   */
  async executeAction(
    input: ExecuteActionInputDTO
  ): Promise<ExecuteActionResultDTO> {
    const response = await getApiClient().post<ExecuteActionResultDTO>(
      `/assistant/actions/execute`,
      input,
    );
    return response;
  },
};
