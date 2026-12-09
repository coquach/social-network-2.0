import { AntDesign, Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import {
  ASSISTANT_QUICK_PROMPTS,
  AiAssistantPolicy,
  filterAssistantNavigateActions,
  findLatestPolicyBlockedRetryTarget,
  getAssistantMessageActions,
  getAssistantMessageCards,
  getAssistantProposeActions,
  getPolicyBlockBannerState,
  type ExecuteActionResultDTO,
} from "@repo/shared";
import { Button } from "heroui-native/button";
import { Spinner } from "heroui-native/spinner";
import React from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { ActionConfirmationCard } from "./action-confirmation-card";
import { AssistantActionButtons } from "./assistant-action-buttons";
import { AssistantCards } from "./assistant-cards";
import { AssistantMarkdown } from "./assistant-markdown";

export type AssistantMessageItem = {
  id: string;
  conversationId?: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: number;
  isPending?: boolean;
  metadata?: Record<string, unknown>;
};

type AssistantMessageListProps = {
  proposalsDisabled?: boolean;
  messages: AssistantMessageItem[];
  isLoading: boolean;
  isResponding: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onFetchNextPage?: () => void;
  onActionNavigate?: (path: string) => void;
  onStatusChange?: (
    key: string,
    status: 'idle' | 'executing' | 'success' | 'cancelled' | 'error',
    message?: string,
  ) => void;
  conversationId?: string;
  aiPolicy?: string;
  grantedFullPolicyForMessageId?: string | null;
  onGrantFullPolicy?: (messageId: string) => void;
  onRetryPolicyBlockedPrompt?: (prompt: string) => void;
  onProposalExecuted?: (result: ExecuteActionResultDTO) => void;
  onSelectPrompt?: (prompt: string) => void;
};

function AssistantMessageSkeleton() {
  return (
    <View className="gap-3">
      {Array.from({ length: 6 }).map((_, index) => {
        const isRight = index % 2 === 0;

        return (
          <View
            key={`assistant-skeleton-${index}`}
            className={isRight ? "items-end" : "items-start"}
          >
            <View
              className={
                isRight
                  ? "h-10 w-[72%] rounded-[16px] bg-app-primary/25"
                  : "h-10 w-[62%] rounded-[16px] bg-app-surface-dark/15 dark:bg-app-surface/20"
              }
            />
          </View>
        );
      })}
    </View>
  );
}

export function AssistantMessageList({
  proposalsDisabled = false,
  messages,
  isLoading,
  isResponding,
  hasNextPage = false,
  isFetchingNextPage = false,
  onFetchNextPage,
  onActionNavigate,
  onStatusChange,
  conversationId,
  aiPolicy,
  grantedFullPolicyForMessageId,
  onGrantFullPolicy,
  onRetryPolicyBlockedPrompt,
  onProposalExecuted,
  onSelectPrompt,
}: AssistantMessageListProps) {
  // Dữ liệu từ hook đã được chuẩn hóa theo thứ tự cũ -> mới.
  // Ẩn bubble assistant rỗng trước khi chunk đầu tiên về (đồng bộ với Web).
  const orderedMessages = React.useMemo(
    () =>
      messages.filter(
        (msg) => !(msg.role === "assistant" && msg.isPending && !msg.content),
      ),
    [messages],
  );
  const isWaitingFirstChunk = React.useMemo(
    () =>
      isResponding &&
      !messages.some(
        (msg) =>
          msg.role === "assistant" && msg.isPending && msg.content.length > 0,
      ),
    [isResponding, messages],
  );
  const policyRetryTarget = React.useMemo(
    () => findLatestPolicyBlockedRetryTarget(orderedMessages, aiPolicy),
    [orderedMessages, aiPolicy],
  );
  const listRef = React.useRef<FlashListRef<AssistantMessageItem>>(null);
  const isAtBottomRef = React.useRef(true);
  const hasInitialScrollRef = React.useRef(false);
  const previousLastMessageIdRef = React.useRef<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = React.useState(false);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const handleCopyMessage = React.useCallback((id: string, text: string) => {
    void Clipboard.setStringAsync(text);
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  }, []);

  const lastMessage = orderedMessages.at(-1) ?? null;

  const scrollToBottom = React.useCallback((animated: boolean) => {
    requestAnimationFrame(() => {
      listRef.current?.scrollToEnd({ animated });
    });
  }, []);

  React.useEffect(() => {
    if (orderedMessages.length === 0) {
      hasInitialScrollRef.current = false;
      previousLastMessageIdRef.current = null;
      isAtBottomRef.current = true;
      setShowScrollToBottom(false);
      return;
    }

    if (!hasInitialScrollRef.current) {
      hasInitialScrollRef.current = true;
      previousLastMessageIdRef.current = lastMessage?.id ?? null;
      scrollToBottom(false);
    }
  }, [lastMessage?.id, orderedMessages.length, scrollToBottom]);

  React.useEffect(() => {
    if (!lastMessage?.id) {
      return;
    }

    const previousLastMessageId = previousLastMessageIdRef.current;

    // FlashList maintainVisibleContentPosition handles smooth growth during streaming;
    // only imperatively scroll when a brand-new message ID arrives.
    if (previousLastMessageId !== lastMessage.id) {
      previousLastMessageIdRef.current = lastMessage.id;

      if (isAtBottomRef.current) {
        setShowScrollToBottom(false);
        scrollToBottom(true);
      } else {
        setShowScrollToBottom(true);
      }
    }
  }, [lastMessage?.id, scrollToBottom]);

  const handleScroll = React.useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const distanceToBottom =
        contentSize.height - (contentOffset.y + layoutMeasurement.height);
      const isAtBottom = distanceToBottom < 72;

      isAtBottomRef.current = isAtBottom;

      if (isAtBottom && showScrollToBottom) {
        setShowScrollToBottom(false);
      }
    },
    [showScrollToBottom],
  );

  return (
    <View className="flex-1 bg-app-surface px-3 dark:bg-app-surface-dark">
      <View className="flex-1">
        {isLoading && messages.length === 0 ? (
          <AssistantMessageSkeleton />
        ) : (
          <FlashList
            ref={listRef}
            data={orderedMessages}
            keyExtractor={(item: AssistantMessageItem) => item.id}
            maintainVisibleContentPosition={{
              autoscrollToBottomThreshold: 0.2,
              animateAutoScrollToBottom: true,
            }}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent:
                orderedMessages.length === 0 ? "center" : "flex-end",
              paddingTop: 14,
              paddingBottom: 24,
            }}
            onScroll={handleScroll}
            scrollEventThrottle={16}
            onStartReached={() => {
              if (hasNextPage && !isFetchingNextPage) {
                onFetchNextPage?.();
              }
            }}
            onStartReachedThreshold={0.08}
            ListHeaderComponent={
              isFetchingNextPage ? (
                <View className="pb-4 pt-2">
                  <Spinner size="sm" color="default" />
                </View>
              ) : null
            }
            renderItem={({ item }: { item: AssistantMessageItem }) => {
              const message = item;

              if (message.role === "system") {
                return (
                  <View className="w-full my-3 flex-row items-center px-2">
                    <View className="h-[1px] flex-1 bg-app-border dark:bg-app-border-dark" />
                    <View className="mx-2 max-w-[85%] rounded-full bg-app-surface px-3 py-1.5 dark:bg-app-surface-dark">
                      <Text className="text-center text-[11px] italic text-app-muted-fg dark:text-app-muted-fg-dark">
                        {message.content}
                      </Text>
                    </View>
                    <View className="h-[1px] flex-1 bg-app-border dark:bg-app-border-dark" />
                  </View>
                );
              }

              const isUser = message.role === "user";
              const isStreaming = message.isPending && !isUser;

              return (
                <View className="w-full py-1">
                  <View
                    className={
                      isUser
                        ? "ml-auto max-w-[85%] rounded-[16px] bg-app-primary px-3 py-2"
                        : "mr-auto max-w-[85%] rounded-[16px] border-[1.5px] border-app-border bg-white px-3 py-2 shadow-xs dark:border-app-border-dark dark:bg-app-surface-elevated-dark"
                    }
                  >
                    {isUser ? (
                      <Text className="text-sm leading-5 text-white">
                        {message.content}
                      </Text>
                    ) : (
                      <View>
                        <AssistantMarkdown
                          content={message.content}
                          onNavigate={onActionNavigate}
                        />
                        {isStreaming && (
                          <View className="mt-1 h-3.5 w-1.5 rounded-xs bg-app-primary animate-pulse" />
                        )}
                      </View>
                    )}
                    {!isUser && (
                      <>
                        {(() => {
                          const cards = getAssistantMessageCards(message.metadata);
                          const proposals = getAssistantProposeActions(message.metadata);
                          const bannerState = getPolicyBlockBannerState(
                            message.content,
                            message.metadata,
                            aiPolicy,
                          );
                          const showRetryAfterGrant =
                            aiPolicy === AiAssistantPolicy.FULL &&
                            grantedFullPolicyForMessageId === message.id &&
                            policyRetryTarget?.messageId === message.id &&
                            Boolean(onRetryPolicyBlockedPrompt);
                          const navActions = filterAssistantNavigateActions(
                            getAssistantMessageActions(message.metadata),
                            bannerState,
                            showRetryAfterGrant,
                          );

                          return (
                            <>
                              <AssistantCards
                                cards={cards}
                                onNavigate={onActionNavigate}
                              />
                              <ActionConfirmationCard
                                proposals={proposalsDisabled ? [] : proposals}
                                conversationId={message.conversationId || conversationId}
                                onExecuted={onProposalExecuted}
                                onStatusChange={onStatusChange}
                              />
                              <AssistantActionButtons
                                actions={navActions}
                                variant={cards.length > 0 ? "secondary" : "default"}
                                onNavigate={onActionNavigate}
                              />
                              {showRetryAfterGrant && policyRetryTarget ? (
                                <View className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/90 p-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/40">
                                  <View className="flex-row items-center gap-1.5">
                                    <Ionicons name="checkmark-circle" size={14} color="#10b981" />
                                    <Text className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                                      Đã bật chế độ Đầy đủ tính năng
                                    </Text>
                                  </View>
                                  <TouchableOpacity
                                    disabled={isResponding}
                                    onPress={() => {
                                      onRetryPolicyBlockedPrompt?.(policyRetryTarget.userPrompt);
                                    }}
                                    className="mt-2 self-start flex-row items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5"
                                  >
                                    <Ionicons name="refresh" size={12} color="#ffffff" />
                                    <Text className="text-xs font-semibold text-white">
                                      Thử lại câu hỏi vừa rồi
                                    </Text>
                                  </TouchableOpacity>
                                </View>
                              ) : bannerState ? (
                                <View className="mt-2.5 rounded-xl border border-indigo-200 bg-indigo-50/90 p-2.5 dark:border-indigo-900/60 dark:bg-indigo-950/40">
                                  {bannerState === "user_restricted" ? (
                                    <>
                                      <Text className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                                        Chế độ Riêng tư tối đa đang bật
                                      </Text>
                                      <Text className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                                        AI cần quyền Đầy đủ tính năng để tìm kiếm dữ liệu hoặc thao tác thay bạn.
                                      </Text>
                                      {onGrantFullPolicy ? (
                                        <TouchableOpacity
                                          onPress={() => onGrantFullPolicy(message.id)}
                                          className="mt-2 self-start rounded-lg bg-indigo-600 px-3 py-1.5"
                                        >
                                          <Text className="text-xs font-semibold text-white">
                                            Cấp quyền Đầy đủ tính năng
                                          </Text>
                                        </TouchableOpacity>
                                      ) : null}
                                    </>
                                  ) : (
                                    <>
                                      <Text className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                                        Quyền truy cập dữ liệu cá nhân tạm thời bị hạn chế
                                      </Text>
                                      <Text className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                                        Hệ thống đang tạm giới hạn truy cập thông tin cá nhân để bảo vệ an toàn. Bạn có thể thử lại sau ít phút.
                                      </Text>
                                    </>
                                  )}
                                </View>
                              ) : null}
                            </>
                          );
                        })()}
                      </>
                    )}
                    {!isUser && !message.isPending && message.content ? (
                      <View className="mt-2 flex-row items-center justify-end border-t border-app-border/40 pt-1.5 dark:border-app-border-dark/40">
                        <TouchableOpacity
                          onPress={() => handleCopyMessage(message.id, message.content)}
                          className="flex-row items-center gap-1 py-0.5"
                          accessibilityRole="button"
                          accessibilityLabel="Sao chép phản hồi"
                        >
                          <Ionicons
                            name={copiedId === message.id ? "checkmark" : "copy-outline"}
                            size={12}
                            color={copiedId === message.id ? "#10b981" : "#64748b"}
                          />
                          <Text className="text-[11px] text-app-muted-fg dark:text-app-muted-fg-dark">
                            {copiedId === message.id ? "Đã chép" : "Sao chép"}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                    {message.isPending && isUser ? (
                      <Text className="mt-1 text-[11px] text-white/80">Đang gửi...</Text>
                    ) : null}
                  </View>
                </View>
              );
            }}
            ListEmptyComponent={
              <View className="flex-1 items-center justify-center px-3 py-6">
                <View className="mb-3 h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15">
                  <Ionicons name="sparkles" size={26} color="#0ea5e9" />
                </View>
                <Text className="text-center text-base font-bold text-app-fg dark:text-app-fg-dark">
                  Xin chào! Tôi có thể giúp gì?
                </Text>
                <Text className="mt-1 text-center text-xs leading-5 text-app-muted-fg dark:text-app-muted-fg-dark">
                  Chia sẻ cảm xúc, tìm kiếm bạn bè, nhóm hoặc hỏi về các tính năng Sentimeta.
                </Text>
                {onSelectPrompt ? (
                  <View className="mt-5 w-full gap-2">
                    {ASSISTANT_QUICK_PROMPTS.map((prompt, index) => (
                      <TouchableOpacity
                        key={`quick-prompt-${index}`}
                        onPress={() => onSelectPrompt(prompt.text)}
                        className="flex-row items-center gap-2.5 rounded-2xl border border-app-border bg-app-surface-elevated px-3.5 py-2.5 dark:border-app-border-dark dark:bg-app-surface-elevated-dark"
                      >
                        <Text className="text-base">{prompt.emoji}</Text>
                        <Text
                          numberOfLines={1}
                          className="flex-1 text-xs font-medium text-app-fg dark:text-app-fg-dark"
                        >
                          {prompt.text}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : null}
              </View>
            }
          />
        )}

        {isWaitingFirstChunk ? (
          <Text className="mt-2 text-xs italic text-app-muted-fg dark:text-app-muted-fg-dark">
            Trợ lý đang trả lời...
          </Text>
        ) : null}
      </View>

      {showScrollToBottom ? (
        <Button
          variant="secondary"
          className="mt-3 self-end rounded-full px-3"
          onPress={() => {
            setShowScrollToBottom(false);
            scrollToBottom(true);
          }}
        >
          <AntDesign name="down" size={12} color="#0ea5e9" />
          <Text className="ml-1 text-xs font-semibold text-app-muted-fg dark:text-app-muted-fg-dark">
            Về tin nhắn mới
          </Text>
        </Button>
      ) : null}
    </View>
  );
}
