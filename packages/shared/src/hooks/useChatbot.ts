"use client";

/**
 * Chatbot-related React Query hooks
 *
 * Platform-agnostic hooks for assistant/chatbot endpoints.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { chatbotService } from '../api/services/chatbot.service';
import {
  executeInlineCardAction,
  getAssistantMessageActions,
  getQueryKeysToInvalidateForAssistantAction,
  resolveCardInteraction,
} from '../navigation/actions';
import { queryKeys } from './query-keys';
import type {
  AssistantProposeAction,
  AssistantRespondDataDTO,
  AssistantShowCardAction,
  ChatbotClearHistoryResultDTO,
  ChatbotHistoryPageDTO,
  ChatbotHistoryMessageDTO,
  SurfaceContextDTO,
} from '../types';

/**
 * Get assistant chat history with cursor pagination.
 */
export const useAssistantHistory = (
  userId: string,
  pageSize?: number,
  conversationId?: string,
  enabled = true,
) => {
  return useInfiniteQuery<ChatbotHistoryPageDTO, Error>({
    queryKey: queryKeys.chatbot.history(userId, pageSize, conversationId),
    queryFn: ({ pageParam }) =>
      chatbotService.getHistory(userId, {
        limit: pageSize,
        cursor: pageParam as string | undefined,
        conversationId,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.hasNextPage ? lastPage.nextCursor ?? undefined : undefined,
    initialPageParam: undefined as string | undefined,
    enabled: enabled && !!userId,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });
};

/**
 * Manage assistant conversations (multi-session).
 */
export const useAssistantConversations = (
  userId: string,
  limit = 20,
  enabled = true,
) => {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: queryKeys.chatbot.conversations(userId),
    queryFn: () => chatbotService.getConversations({ limit }),
    enabled: enabled && !!userId,
  });

  const createMutation = useMutation({
    mutationFn: (title?: string) => chatbotService.createConversation(title),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.chatbot.conversations(userId),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (conversationId: string) =>
      chatbotService.deleteConversation(conversationId),
    onSuccess: (_data, conversationId) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.chatbot.conversations(userId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.chatbot.history(userId),
      });
      queryClient.removeQueries({
        queryKey: queryKeys.chatbot.history(userId, undefined, conversationId),
      });
    },
  });

  return {
    ...query,
    conversations: query.data?.items ?? [],
    totalCount: query.data?.total ?? 0,
    createConversation: createMutation.mutateAsync,
    deleteConversation: deleteMutation.mutateAsync,
    isCreating: createMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
};

/**
 * Clear assistant chat history and invalidate cached history query.
 */
export const useClearAssistantHistory = () => {
  const queryClient = useQueryClient();

  return useMutation<ChatbotClearHistoryResultDTO, Error, { userId: string }>({
    mutationFn: ({ userId }) => chatbotService.clearHistory(userId),
    onSuccess: (_result, { userId }) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.chatbot.history(userId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.chatbot.conversations(userId),
      });
    },
  });
};

type UseAssistantChatSessionOptions = {
  limit?: number;
  enabled?: boolean;
  canSend?: boolean;
  surface?: SurfaceContextDTO;
  conversationId?: string;
  onConversationCreated?: (newConversationId: string) => void;
};

const LOCAL_CACHE_SOURCE = 'local-cache';
const LOCAL_PENDING_SOURCE = 'local-pending';
const LOCAL_RECONCILE_WINDOW_MS = 2 * 60 * 1000;
const LOCAL_RECONCILE_CLOCK_SKEW_MS = 5 * 1000;
const HISTORY_PERSISTENCE_CHECK_MAX_ATTEMPTS = 5;
const HISTORY_PERSISTENCE_CHECK_DELAY_MS = 350;

const toMessageTimestamp = (createdAt: string): number => {
  const parsed = Date.parse(createdAt);
  if (Number.isFinite(parsed)) {
    return parsed;
  }

  const numeric = Number(createdAt);
  if (Number.isFinite(numeric)) {
    return numeric < 1e12 ? numeric * 1000 : numeric;
  }

  return Number.NaN;
};

const normalizeMessageContent = (content: string): string => {
  return content.trim().replace(/\s+/g, ' ');
};

const sleep = (ms: number): Promise<void> => {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
};

const getMessageSource = (
  message: ChatbotHistoryMessageDTO,
): string | undefined => {
  const source = message.metadata?.source;
  return typeof source === 'string' ? source : undefined;
};

const isLocalMessage = (message: ChatbotHistoryMessageDTO): boolean => {
  return message.id.startsWith('local:');
};

const hasMatchingServerMessage = (
  localMessage: ChatbotHistoryMessageDTO,
  serverMessages: ChatbotHistoryMessageDTO[],
): boolean => {
  const localTimestamp = toMessageTimestamp(localMessage.createdAt);
  const localContent = normalizeMessageContent(localMessage.content);

  return serverMessages.some((serverMessage) => {
    if (serverMessage.role !== localMessage.role) {
      return false;
    }

    if (normalizeMessageContent(serverMessage.content) !== localContent) {
      return false;
    }

    const serverTimestamp = toMessageTimestamp(serverMessage.createdAt);
    if (!Number.isFinite(localTimestamp) || !Number.isFinite(serverTimestamp)) {
      return true;
    }

    // Do not match with an older server row when user sends the same text again.
    if (serverTimestamp + LOCAL_RECONCILE_CLOCK_SKEW_MS < localTimestamp) {
      return false;
    }

    return Math.abs(serverTimestamp - localTimestamp) <= LOCAL_RECONCILE_WINDOW_MS;
  });
};

const reconcileHistoryMessages = (
  rawMessages: ChatbotHistoryMessageDTO[],
): ChatbotHistoryMessageDTO[] => {
  // Backend pages are newest -> oldest. Keep that invariant for cache operations,
  // then reverse once for UI (oldest -> newest).
  const uniqueNewestFirst: ChatbotHistoryMessageDTO[] = [];
  const seenIds = new Set<string>();

  for (const message of rawMessages) {
    if (seenIds.has(message.id)) {
      continue;
    }

    seenIds.add(message.id);
    uniqueNewestFirst.push(message);
  }

  const serverMessages = uniqueNewestFirst.filter(
    (message) => !isLocalMessage(message),
  );
  const reconciledNewestFirst = uniqueNewestFirst.filter((message) => {
    if (!isLocalMessage(message)) {
      return true;
    }

    const source = getMessageSource(message);
    if (source !== LOCAL_CACHE_SOURCE && source !== LOCAL_PENDING_SOURCE) {
      return true;
    }

    if (source === LOCAL_PENDING_SOURCE) {
      return true;
    }

    return !hasMatchingServerMessage(message, serverMessages);
  });

  return [...reconciledNewestFirst].reverse();
};

const hasPersistedAssistantReply = (
  serverMessages: ChatbotHistoryMessageDTO[],
  reply: string,
): boolean => {
  const normalizedReply = normalizeMessageContent(reply);
  return serverMessages.some((message) => {
    return (
      message.role === 'assistant' &&
      normalizeMessageContent(message.content) === normalizedReply
    );
  });
};

const waitForAssistantReplyPersistence = async (
  userId: string,
  reply: string,
  pageSize: number,
  conversationId?: string,
): Promise<boolean> => {
  for (let attempt = 0; attempt < HISTORY_PERSISTENCE_CHECK_MAX_ATTEMPTS; attempt += 1) {
    try {
      const page = await chatbotService.getHistory(userId, {
        limit: pageSize,
        conversationId,
      });
      if (hasPersistedAssistantReply(page.data, reply)) {
        return true;
      }
    } catch {
      // Ignore transient check errors and continue retrying.
    }

    if (attempt < HISTORY_PERSISTENCE_CHECK_MAX_ATTEMPTS - 1) {
      await sleep(HISTORY_PERSISTENCE_CHECK_DELAY_MS);
    }
  }

  return false;
};

const createLocalHistoryMessage = (
  params: {
    userId: string;
    role: 'user' | 'assistant';
    content: string;
    conversationId?: string;
    sources?: ChatbotHistoryMessageDTO['sources'];
    metadata?: Record<string, unknown>;
  },
  offsetMs = 0,
): ChatbotHistoryMessageDTO => {
  const timestamp = Date.now() + offsetMs;
  return {
    id: `local:${params.role}:${timestamp}`,
    conversationId: params.conversationId ?? '',
    userId: params.userId,
    role: params.role,
    content: params.content,
    intent: null,
    sources: params.sources ?? [],
    metadata: params.metadata ?? {},
    createdAt: new Date(timestamp).toISOString(),
  };
};

const generateUuidV4 = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
};

/**
 * High-level assistant chat session hook.
 * Encapsulates history query, send/clear mutations, and optimistic cache update.
 * Supports real-time streaming responses.
 */
export const useAssistantChatSession = (
  userId: string,
  options?: UseAssistantChatSessionOptions,
) => {
  const queryClient = useQueryClient();
  const isNewDraft = options?.conversationId === 'new';
  const historyLimit = options?.limit ?? 20;
  const historyEnabled = (options?.enabled ?? true) && !isNewDraft;
  const [lastError, setLastError] = useState<Error | null>(null);
  const [isSyncingHistory, setIsSyncingHistory] = useState(false);
  const [isResponding, setIsResponding] = useState(false);
  const isSendingMessageRef = useRef(false);
  const activeAbortControllerRef = useRef<AbortController | null>(null);
  const resolvedConversationId = isNewDraft ? 'new' : options?.conversationId;
  const currentConversationIdRef = useRef(resolvedConversationId);
  currentConversationIdRef.current = resolvedConversationId;

  useEffect(() => {
    if (options?.enabled === false) {
      activeAbortControllerRef.current?.abort();
      activeAbortControllerRef.current = null;
    }
  }, [options?.enabled]);

  useEffect(() => {
    return () => {
      activeAbortControllerRef.current?.abort();
      activeAbortControllerRef.current = null;
    };
  }, [resolvedConversationId, userId]);

  const historyQueryKey = useMemo(
    () => queryKeys.chatbot.history(userId, historyLimit, isNewDraft ? 'new' : options?.conversationId),
    [userId, historyLimit, options?.conversationId, isNewDraft],
  );

  const historyQuery = useAssistantHistory(
    userId,
    historyLimit,
    resolvedConversationId,
    historyEnabled,
  );
  const clearMutation = useClearAssistantHistory();

  const historyMessages = useMemo(() => {
    if (isNewDraft) {
      const cached = queryClient.getQueryData<InfiniteData<ChatbotHistoryPageDTO>>(historyQueryKey);
      const raw = cached?.pages.flatMap((page) => page.data) ?? [];
      return reconcileHistoryMessages(raw);
    }
    const raw = historyQuery.data?.pages.flatMap((page) => page.data) ?? [];
    return reconcileHistoryMessages(raw);
  }, [historyQuery.data?.pages, isNewDraft, historyQueryKey, queryClient]);

  const sendMessage = useCallback(
    async (message: string, overrideSurface?: SurfaceContextDTO): Promise<boolean> => {
      const normalizedMessage = message.trim();
      if (
        !normalizedMessage ||
        options?.canSend === false ||
        !userId ||
        isResponding ||
        clearMutation.isPending ||
        isSendingMessageRef.current ||
        isSyncingHistory
      ) {
        return false;
      }

      isSendingMessageRef.current = true;
      setIsResponding(true);
      setLastError(null);

      const targetConversationId = resolvedConversationId;

      const optimisticUserMessage = createLocalHistoryMessage({
        userId,
        role: 'user',
        content: normalizedMessage,
        conversationId: targetConversationId,
        metadata: {
          source: LOCAL_PENDING_SOURCE,
          isPending: true,
        },
      });

      const assistantMessageId = `local:assistant:${Date.now()}`;
      const optimisticAssistantMessage = createLocalHistoryMessage({
        userId,
        role: 'assistant',
        content: '',
        conversationId: targetConversationId,
        metadata: {
          source: LOCAL_PENDING_SOURCE,
          isPending: true,
        },
      }, 1);
      optimisticAssistantMessage.id = assistantMessageId;

      // Prepend optimistic messages to cache
      queryClient.setQueryData<InfiniteData<ChatbotHistoryPageDTO>>(
        historyQueryKey,
        (old) => {
          if (!old) {
            return {
              pages: [{ data: [optimisticAssistantMessage, optimisticUserMessage], nextCursor: null, hasNextPage: false }],
              pageParams: [undefined],
            };
          }
          const firstPage = old.pages[0];
          return {
            ...old,
            pages: [
              { ...firstPage, data: [optimisticAssistantMessage, optimisticUserMessage, ...firstPage.data] },
              ...old.pages.slice(1),
            ],
          };
        },
      );

      let fullReply = '';
      let lastResult: AssistantRespondDataDTO | null = null;
      let receivedAnyChunk = false;
      const abortController = new AbortController();
      activeAbortControllerRef.current = abortController;

      const migrateNewConversationIfNeeded = (createdConversationId?: string) => {
        const isCreatingNewConversation =
          (isNewDraft || !options?.conversationId) && !!createdConversationId;

        if (isCreatingNewConversation && createdConversationId) {
          const newKey = queryKeys.chatbot.history(userId, historyLimit, createdConversationId);
          const currentCached =
            queryClient.getQueryData<InfiniteData<ChatbotHistoryPageDTO>>(historyQueryKey);
          if (currentCached) {
            queryClient.setQueryData(newKey, currentCached);
          }
          if (isNewDraft) {
            queryClient.removeQueries({ queryKey: historyQueryKey, exact: true });
          }
          if (
            options?.onConversationCreated &&
            currentConversationIdRef.current === targetConversationId
          ) {
            options.onConversationCreated(createdConversationId);
          }
        }
      };

      const finalizePartialMessages = () => {
        queryClient.setQueryData<InfiniteData<ChatbotHistoryPageDTO>>(
          historyQueryKey,
          (old) => {
            if (!old) return old;
            return {
              ...old,
              pages: old.pages.map((page, idx) =>
                idx === 0
                  ? {
                      ...page,
                      data: page.data.map((msg) =>
                        msg.id === assistantMessageId
                          ? {
                              ...msg,
                              conversationId: lastResult?.conversationId ?? msg.conversationId,
                              metadata: {
                                ...msg.metadata,
                                isPending: false,
                                source: LOCAL_CACHE_SOURCE,
                              },
                            }
                          : msg.id === optimisticUserMessage.id
                            ? {
                                ...msg,
                                conversationId: lastResult?.conversationId ?? msg.conversationId,
                                metadata: {
                                  ...msg.metadata,
                                  isPending: false,
                                  source: LOCAL_CACHE_SOURCE,
                                },
                              }
                            : msg,
                      ),
                    }
                  : page,
              ),
            };
          },
        );
        migrateNewConversationIfNeeded(lastResult?.conversationId);
        void queryClient.invalidateQueries({
          queryKey: queryKeys.chatbot.conversations(userId),
        });
      };

      const rollbackOptimisticMessages = () => {
        queryClient.setQueryData<InfiniteData<ChatbotHistoryPageDTO>>(
          historyQueryKey,
          (old) => {
            if (!old) return old;
            const firstPage = old.pages[0];
            return {
              ...old,
              pages: [
                {
                  ...firstPage,
                  data: firstPage.data.filter(
                    (item) =>
                      item.id !== optimisticUserMessage.id &&
                      item.id !== assistantMessageId,
                  ),
                },
                ...old.pages.slice(1),
              ],
            };
          },
        );
      };

      try {
        const surface = overrideSurface ?? options?.surface;
        const clientMessageId = generateUuidV4();

        const stream = chatbotService.streamRespond(
          {
            message: normalizedMessage,
            clientMessageId,
            surface,
            conversationId: targetConversationId,
          },
          { signal: abortController.signal },
        );

        for await (const chunk of stream) {
          receivedAnyChunk = true;
          fullReply += chunk.reply;
          lastResult = chunk;

          // Update assistant message in cache with partial reply
          queryClient.setQueryData<InfiniteData<ChatbotHistoryPageDTO>>(
            historyQueryKey,
            (old) => {
              if (!old) return old;
              return {
                ...old,
                pages: old.pages.map((page, idx) => 
                  idx === 0 
                    ? {
                        ...page,
                        data: page.data.map(msg => 
                          msg.id === assistantMessageId 
                            ? { 
                                ...msg, 
                                content: fullReply, 
                                sources: chunk.sources && chunk.sources.length > 0 ? chunk.sources : msg.sources,
                                metadata: {
                                  ...msg.metadata,
                                  actions: chunk.suggestedActions && chunk.suggestedActions.length > 0 
                                    ? chunk.suggestedActions 
                                    : getAssistantMessageActions(msg.metadata),
                                  cards: chunk.cards && chunk.cards.length > 0
                                    ? chunk.cards
                                    : (msg.metadata as { cards?: unknown })?.cards,
                                  proposals: chunk.proposals && chunk.proposals.length > 0
                                    ? chunk.proposals
                                    : (msg.metadata as { proposals?: unknown })?.proposals,
                                  policyBlocked: chunk.policyBlocked ?? (msg.metadata as { policyBlocked?: boolean })?.policyBlocked,
                                },
                              } 
                            : msg
                        )
                      }
                    : page
                ),
              };
            },
          );
        }

        if (activeAbortControllerRef.current === abortController) {
          activeAbortControllerRef.current = null;
        }

        if (!lastResult) throw new Error('No response from assistant');

        // Mark as finished (isPending: false)
        queryClient.setQueryData<InfiniteData<ChatbotHistoryPageDTO>>(
          historyQueryKey,
          (old) => {
            if (!old) return old;
            return {
              ...old,
              pages: old.pages.map((page, idx) => 
                idx === 0 
                  ? {
                      ...page,
                      data: page.data.map(msg => 
                        msg.id === assistantMessageId 
                          ? { 
                              ...msg, 
                              conversationId: lastResult?.conversationId ?? msg.conversationId,
                              metadata: { 
                                ...msg.metadata, 
                                isPending: false, 
                                source: LOCAL_CACHE_SOURCE,
                                model: lastResult?.model,
                                provider: lastResult?.provider,
                                requestId: lastResult?.requestId,
                                latencyMs: lastResult?.latencyMs,
                                actions: lastResult?.suggestedActions && lastResult.suggestedActions.length > 0
                                  ? lastResult.suggestedActions
                                  : getAssistantMessageActions(msg.metadata),
                                cards: lastResult?.cards && lastResult.cards.length > 0
                                  ? lastResult.cards
                                  : (msg.metadata as { cards?: unknown })?.cards,
                                proposals: lastResult?.proposals && lastResult.proposals.length > 0
                                  ? lastResult.proposals
                                  : (msg.metadata as { proposals?: unknown })?.proposals,
                                policyBlocked: lastResult?.policyBlocked ?? (msg.metadata as { policyBlocked?: boolean })?.policyBlocked,
                              } 
                            } 
                          : msg.id === optimisticUserMessage.id
                            ? {
                                ...msg,
                                conversationId: lastResult?.conversationId ?? msg.conversationId,
                                metadata: { ...msg.metadata, isPending: false, source: LOCAL_CACHE_SOURCE },
                              }
                            : msg
                      )
                    }
                  : page
              ),
            };
          },
        );

        migrateNewConversationIfNeeded(lastResult.conversationId);

        void queryClient.invalidateQueries({
          queryKey: queryKeys.chatbot.conversations(userId),
        });

        const effectiveConversationId =
          lastResult.conversationId || (isNewDraft ? undefined : options?.conversationId);

        setIsSyncingHistory(true);
        void (async () => {
          try {
            const hasPersistedReply = await waitForAssistantReplyPersistence(
              userId,
              fullReply,
              historyLimit,
              effectiveConversationId,
            );
            if (hasPersistedReply) {
              await queryClient.invalidateQueries({
                queryKey: queryKeys.chatbot.history(
                  userId,
                  historyLimit,
                  effectiveConversationId,
                ),
              });
            }
            await queryClient.invalidateQueries({
              queryKey: queryKeys.chatbot.conversations(userId),
            });
          } finally {
            setIsSyncingHistory(false);
          }
        })();
        return true;
      } catch (error) {
        const wasAborted =
          abortController.signal.aborted ||
          (error instanceof Error && error.name === 'AbortError');
        const hasPartialReply = receivedAnyChunk && fullReply.trim().length > 0;

        if (wasAborted) {
          if (hasPartialReply) {
            finalizePartialMessages();
            return true;
          }
          rollbackOptimisticMessages();
          return false;
        }

        if (hasPartialReply) {
          finalizePartialMessages();
          setLastError(error as Error);
          return true;
        }

        rollbackOptimisticMessages();
        setLastError(error as Error);
        return false;
      } finally {
        if (activeAbortControllerRef.current === abortController) {
          activeAbortControllerRef.current = null;
        }
        isSendingMessageRef.current = false;
        setIsResponding(false);
      }
    },
    [historyLimit, historyQueryKey, isResponding, isSyncingHistory, queryClient, userId, clearMutation.isPending, options?.canSend, options?.conversationId, options?.surface, isNewDraft, options?.onConversationCreated],
  );

  const clearHistory = useCallback(async () => {
    if (
      !userId ||
      clearMutation.isPending ||
      isResponding ||
      isSyncingHistory
    ) {
      return;
    }

    setLastError(null);

    try {
      await clearMutation.mutateAsync({ userId });
    } catch (error) {
      setLastError(error as Error);
    }
  }, [clearMutation, isResponding, isSyncingHistory, userId]);

  const resetError = useCallback(() => {
    setLastError(null);
    clearMutation.reset();
  }, [clearMutation]);

  const updateProposalStatus = useCallback(
    (
      key: string,
      status: 'idle' | 'executing' | 'success' | 'cancelled' | 'error',
      message?: string,
    ) => {
      queryClient.setQueryData<InfiniteData<ChatbotHistoryPageDTO>>(
        historyQueryKey,
        (old) => {
          if (!old) return old;
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              data: page.data.map((msg) => {
                const proposals = msg.metadata?.proposals as AssistantProposeAction[] | undefined;
                const actions = msg.metadata?.actions as Array<Record<string, unknown>> | undefined;

                const hasProposalMatch =
                  Array.isArray(proposals) &&
                  proposals.some((p) => (p.payload.idempotencyKey || p.id) === key);
                const hasActionMatch =
                  Array.isArray(actions) &&
                  actions.some(
                    (a) =>
                      a?.type === 'propose_action' &&
                      typeof a.payload === 'object' &&
                      a.payload !== null &&
                      (((a.payload as { idempotencyKey?: string }).idempotencyKey || (a.id as string)) === key),
                  );

                if (!hasProposalMatch && !hasActionMatch) return msg;

                const applyStatus = (p: AssistantProposeAction): AssistantProposeAction => {
                  if ((p.payload.idempotencyKey || p.id) === key) {
                    return {
                      ...p,
                      payload: {
                        ...p.payload,
                        status,
                        executionResult: {
                          success: status === 'success',
                          message,
                        },
                      },
                    };
                  }
                  return p;
                };

                return {
                  ...msg,
                  metadata: {
                    ...msg.metadata,
                    ...(hasProposalMatch && proposals
                      ? { proposals: proposals.map(applyStatus) }
                      : {}),
                    ...(hasActionMatch && actions
                      ? {
                          actions: actions.map((a) =>
                            a?.type === 'propose_action' ? applyStatus(a as unknown as AssistantProposeAction) : a,
                          ),
                        }
                      : {}),
                  },
                };
              }),
            })),
          };
        },
      );
    },
    [historyQueryKey, queryClient],
  );

  const retryHistory = useCallback(async () => {
    await historyQuery.refetch();
  }, [historyQuery]);
  const refreshHistory = useCallback(async () => {
    setLastError(null);
    await historyQuery.refetch();
  }, [historyQuery]);
  const isRefreshingHistory =
    historyQuery.isRefetching &&
    !historyQuery.isFetchingNextPage &&
    !historyQuery.isLoading;

  const error = lastError ?? clearMutation.error ?? historyQuery.error ?? null;

  return {
    messages: historyMessages,
    sendMessage,
    clearHistory,
    isLoading: historyQuery.isLoading,
    hasNextPage: historyQuery.hasNextPage,
    isFetchingNextPage: historyQuery.isFetchingNextPage,
    fetchNextPage: historyQuery.fetchNextPage,
    retryHistory,
    refreshHistory,
    isRefreshingHistory,
    isSyncingHistory,
    isResponding,
    isClearing: clearMutation.isPending,
    error,
    isHistoryError: historyQuery.isError && error === historyQuery.error,
    resetError,
    updateProposalStatus,
  };
};

export type InlineCardActionState = {
  status: 'idle' | 'executing' | 'done' | 'error';
  label?: string;
};

export interface UseInlineCardActionsOptions {
  onSuccess?: (message: string) => void;
  onError?: (error: unknown) => void;
}

/**
 * Shared in-session state machine for Interactive Mini Card inline Tier A actions.
 */
export const useInlineCardActions = (options?: UseInlineCardActionsOptions) => {
  const queryClient = useQueryClient();
  const [inlineStates, setInlineStates] = useState<
    Record<string, InlineCardActionState>
  >({});

  const onSuccessRef = useRef(options?.onSuccess);
  const onErrorRef = useRef(options?.onError);
  onSuccessRef.current = options?.onSuccess;
  onErrorRef.current = options?.onError;

  const executeCardAction = useCallback(
    async (card: AssistantShowCardAction) => {
      const interaction = resolveCardInteraction(card);
      if (
        interaction.interactionMode !== 'inline_tier_a' ||
        !interaction.inlineAction ||
        !interaction.entityId
      ) {
        return;
      }

      const current = inlineStates[card.id];
      if (current?.status === 'executing' || current?.status === 'done') {
        return;
      }

      setInlineStates((prev) => ({
        ...prev,
        [card.id]: { status: 'executing' },
      }));

      try {
        const result = await executeInlineCardAction(
          interaction.inlineAction,
          interaction.entityId,
        );
        setInlineStates((prev) => ({
          ...prev,
          [card.id]: {
            status: 'done',
            label:
              result.status === 'already_done'
                ? 'Đã thực hiện'
                : interaction.doneLabel || 'Đã thực hiện',
          },
        }));
        onSuccessRef.current?.(result.message);

        const keysToInvalidate = getQueryKeysToInvalidateForAssistantAction(
          interaction.inlineAction,
        );
        for (const queryKey of keysToInvalidate) {
          void queryClient.invalidateQueries({ queryKey });
        }
      } catch (err) {
        setInlineStates((prev) => ({
          ...prev,
          [card.id]: { status: 'error', label: 'Thử lại' },
        }));
        onErrorRef.current?.(err);
      }
    },
    [inlineStates, queryClient],
  );

  return {
    inlineStates,
    executeCardAction,
  };
};

