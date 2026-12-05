/**
 * Chatbot Service
 * Platform-agnostic chatbot/assistant API operations
 */

import { getApiClient } from '../client';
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

const normalizeStreamChunk = (value: unknown): AssistantRespondDataDTO => {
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

  throw new Error('Chat stream returned an invalid assistant response');
};

function parseStreamError(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

export const chatbotService = {
  /**
   * Stream response from assistant/chatbot
   */
  async *streamRespond(data: AssistantMessageInput): AsyncGenerator<AssistantRespondDataDTO> {
    const client = getApiClient();
    const axiosInstance = client.getAxiosInstance();
    const baseURL = axiosInstance.defaults.baseURL?.replace(/\/+$/, '');
    const onPolicyFailure = client.onPolicyFailure;
    
    const token = await client.getToken();
    
    const url = `${baseURL}/assistant/respond-stream`;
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

    // React Native Fallback: Use XMLHttpRequest since fetch() doesn't support ReadableStream
    if (
      typeof ReadableStream === 'undefined' ||
      (typeof navigator !== 'undefined' && (navigator as any).product === 'ReactNative')
    ) {
      const XHR = (globalThis as any).XMLHttpRequest;
      const xhr = new XHR();
      xhr.open('POST', url, true);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('Accept', 'text/event-stream');
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('ngrok-skip-browser-warning', '1');

      let lastIndex = 0;
      let buffer = '';
      
      const queue: string[] = [];
      let resolveNext: (() => void) | null = null;
      let isDone = false;
      let streamError: any = null;

      xhr.onreadystatechange = () => {
        if (xhr.readyState === 3 || xhr.readyState === 4) {
          const currentText = xhr.responseText || '';
          const newText = currentText.substring(lastIndex);
          lastIndex = currentText.length;
          
          if (newText && xhr.status === 200) {
            buffer += newText;
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            
            for (const line of lines) {
              if (line.startsWith('data: ')) {
                const jsonStr = line.replace('data: ', '').trim();
                if (jsonStr) {
                  queue.push(jsonStr);
                  if (resolveNext) {
                    resolveNext();
                    resolveNext = null;
                  }
                }
              }
            }
          }
          
          if (xhr.readyState === 4) {
            isDone = true;
            if (xhr.status !== 200) {
              onPolicyFailure?.(xhr.status, parseStreamError(currentText), true);
              streamError = new Error(`Chat stream failed: ${xhr.status}`);
            }
            if (resolveNext) {
              resolveNext();
              resolveNext = null;
            }
          }
        }
      };
      
      xhr.onerror = () => {
        if (isDone) return;
        onPolicyFailure?.(0, undefined, true);
        streamError = new Error('Network error during stream');
        isDone = true;
        if (resolveNext) {
          resolveNext();
          resolveNext = null;
        }
      };

      xhr.send(JSON.stringify(requestBody));

      try {
        while (true) {
          if (queue.length > 0) {
            const jsonStr = queue.shift()!;
            let parsed: unknown;
            try {
              parsed = JSON.parse(jsonStr);
            } catch (e) {
              console.error('[chatbotService] Failed to parse SSE chunk:', e);
              continue;
            }
            yield normalizeStreamChunk(parsed);
          } else if (isDone) {
            if (streamError) throw streamError;
            break;
          } else {
            await new Promise<void>(resolve => { resolveNext = resolve; });
          }
        }
      } finally {
        xhr.abort();
      }
      return;
    }

    // Web Environment (Native fetch + ReadableStream)
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'text/event-stream',
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify(requestBody),
    }).catch((error: unknown) => {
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

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        
        // Keep the last partial line in buffer
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const jsonStr = line.replace('data: ', '').trim();
            if (jsonStr) {
              let parsed: unknown;
              try {
                parsed = JSON.parse(jsonStr);
              } catch (e) {
                console.error('[chatbotService] Failed to parse SSE chunk:', e);
                continue;
              }
              yield normalizeStreamChunk(parsed);
            }
          }
        }
      }
    } finally {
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
