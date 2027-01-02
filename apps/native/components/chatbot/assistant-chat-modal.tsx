import { useAuth } from '@clerk/expo';
import { AntDesign, Ionicons } from '@expo/vector-icons';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetTextInput,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import {
  ASSISTANT_PROACTIVE_QUICK_PROMPTS,
  AiAssistantPolicy,
  type ExecuteActionResultDTO,
  type ProactiveCheckinContext,
  getQueryKeysToInvalidateForAssistantAction,
  groupAssistantThreadsByTime,
  resolveSurfaceFromPathname,
  useAssistantPolicyGate,
  useAssistantChatSession,
  useAssistantConversations,
  useAssistantStore,
  useCurrentUser,
  useUpdateProfile,
} from '@repo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'expo-router';
import React from 'react';
import {
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  SlideInLeft,
  SlideOutLeft,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AssistantMessageList,
  type AssistantMessageItem,
} from '~/components/chatbot/assistant-message-list';
import { AssistantPolicyModal } from '~/components/policies/assistant-policy-modal';
import { GhostButton } from '~/components/ui/app-button';
import { appThemeColors } from '~/constants/theme';
import { useAppTheme } from '~/providers/theme-provider';

type AssistantChatModalProps = {
  visible: boolean;
  onClose: () => void;
};

export function AssistantChatModal({
  visible,
  onClose,
}: AssistantChatModalProps) {
  const { userId } = useAuth();
  const policyGate = useAssistantPolicyGate(visible);
  const { canWrite } = policyGate;
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { resolvedTheme } = useAppTheme();
  const colors = appThemeColors[resolvedTheme];

  const bottomSheetRef = React.useRef<BottomSheetModal>(null);
  const hasOpenedRef = React.useRef(false);
  const snapPoints = React.useMemo(() => ['92%'], []);

  const surface = React.useMemo(
    () => resolveSurfaceFromPathname(pathname || '', 'native'),
    [pathname],
  );
  const { data: currentUser } = useCurrentUser();
  const updateProfile = useUpdateProfile();

  const activeThreadId = useAssistantStore((s) => s.activeThreadId);
  const setActiveThreadId = useAssistantStore((s) => s.setActiveThreadId);
  const pendingProactiveContext = useAssistantStore(
    (s) => s.pendingProactiveContext,
  );
  const consumeProactiveContext = useAssistantStore(
    (s) => s.consumeProactiveContext,
  );

  const [input, setInput] = React.useState('');
  const [showThreadsDrawer, setShowThreadsDrawer] = React.useState(false);
  const [grantedFullPolicyForMessageId, setGrantedFullPolicyForMessageId] =
    React.useState<string | null>(null);
  const [activeProactiveContext, setActiveProactiveContext] =
    React.useState<ProactiveCheckinContext | null>(null);
  const [pendingCrisisContext, setPendingCrisisContext] =
    React.useState<ProactiveCheckinContext | null>(null);
  const [showCrisisConfirm, setShowCrisisConfirm] = React.useState(false);
  const fallbackTimestampBaseRef = React.useRef(Date.now());

  React.useEffect(() => {
    if (!visible) {
      Keyboard.dismiss();
      setShowThreadsDrawer(false);
      if (hasOpenedRef.current) {
        bottomSheetRef.current?.dismiss();
      }
      return;
    }

    hasOpenedRef.current = true;
    const frame = requestAnimationFrame(() => {
      bottomSheetRef.current?.present();
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [visible]);

  React.useEffect(() => {
    setGrantedFullPolicyForMessageId(null);
  }, [activeThreadId]);

  const effectiveSurface = React.useMemo(() => {
    if (!activeProactiveContext) return surface;
    return {
      ...surface,
      metadata: {
        chatbotPromptContext: activeProactiveContext.promptContext,
        interventionId: activeProactiveContext.interventionId,
      },
    };
  }, [surface, activeProactiveContext]);

  const {
    conversations: threads,
    deleteConversation: deleteThread,
  } = useAssistantConversations(userId ?? '', 20, visible);

  const groupedThreads = React.useMemo(
    () => groupAssistantThreadsByTime(threads),
    [threads],
  );

  React.useEffect(() => {
    if (
      visible &&
      activeThreadId === null &&
      !activeProactiveContext &&
      !pendingProactiveContext &&
      threads.length > 0
    ) {
      setActiveThreadId(threads[0].id);
    }
  }, [
    visible,
    activeThreadId,
    activeProactiveContext,
    pendingProactiveContext,
    threads,
    setActiveThreadId,
  ]);

  const activeThread = React.useMemo(
    () => threads.find((t) => t.id === activeThreadId),
    [threads, activeThreadId],
  );

  const {
    messages: historyMessages,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    sendMessage,
    clearHistory,
    isResponding,
    isClearing,
    error,
    isHistoryError,
    retryHistory,
    isSyncingHistory,
    resetError,
    updateProposalStatus,
  } = useAssistantChatSession(userId ?? '', {
    canSend: canWrite,
    limit: 20,
    enabled: visible,
    surface: effectiveSurface,
    conversationId: activeThreadId ?? undefined,
    onConversationCreated: (newId) => setActiveThreadId(newId),
  });

  const messages = React.useMemo(() => {
    const fallbackBase = fallbackTimestampBaseRef.current;
    const toTimestamp = (value: string | number | Date | null | undefined) => {
      if (value === null || value === undefined) return Number.NaN;
      if (value instanceof Date) return value.getTime();
      if (typeof value === 'number') {
        return Number.isFinite(value) ? value : Number.NaN;
      }
      const parsed = Date.parse(value);
      return Number.isFinite(parsed) ? parsed : Number.NaN;
    };
    const toStableFallbackTimestamp = (messageId: string, offset: number) => {
      let hash = 0;
      for (let index = 0; index < messageId.length; index += 1) {
        hash = (hash * 33 + messageId.charCodeAt(index)) >>> 0;
      }
      return fallbackBase + (hash % 86_400_000) + offset;
    };

    return historyMessages.map((message, index) => {
      const parsedCreatedAt = toTimestamp(message.createdAt);
      const createdAt =
        Number.isFinite(parsedCreatedAt) && parsedCreatedAt > 0
          ? parsedCreatedAt
          : toStableFallbackTimestamp(message.id, index);

      return {
        id: `server:${message.id}`,
        conversationId: message.conversationId,
        role:
          message.role === 'assistant'
            ? 'assistant'
            : message.role === 'system'
              ? 'system'
              : 'user',
        content: message.content,
        createdAt,
        isPending: message.metadata?.isPending === true,
        metadata: message.metadata,
      } satisfies AssistantMessageItem;
    });
  }, [historyMessages]);

  React.useEffect(() => {
    if (visible && pendingProactiveContext) {
      const isChatting =
        messages.length > 0 || input.trim().length > 0 || isResponding;
      if (isChatting) {
        setPendingCrisisContext(pendingProactiveContext);
        setShowCrisisConfirm(true);
        consumeProactiveContext();
      } else {
        setActiveProactiveContext(pendingProactiveContext);
        setActiveThreadId('new');
        setShowThreadsDrawer(false);
        consumeProactiveContext();
      }
    }
  }, [
    visible,
    pendingProactiveContext,
    consumeProactiveContext,
    messages.length,
    input,
    isResponding,
    setActiveThreadId,
  ]);

  const isChatBusy = isResponding || isSyncingHistory;
  const visibleRef = React.useRef(visible);
  const activeThreadIdRef = React.useRef(activeThreadId);

  React.useEffect(() => {
    visibleRef.current = visible;
  }, [visible]);

  React.useEffect(() => {
    activeThreadIdRef.current = activeThreadId;
  }, [activeThreadId]);

  const handleSend = React.useCallback(async () => {
    if (!userId) return;
    const message = input.trim();
    if (!message || isChatBusy || !canWrite) return;

    const sentThreadId = activeThreadId;
    setInput('');

    try {
      const sent = await sendMessage(message);
      if (sent) {
        setActiveProactiveContext(null);
      } else if (
        visibleRef.current &&
        activeThreadIdRef.current === sentThreadId
      ) {
        setInput((prev) => (prev ? prev : message));
      }
    } catch (sendError) {
      console.error('[assistant] send failed:', sendError);
      if (visibleRef.current && activeThreadIdRef.current === sentThreadId) {
        setInput((prev) => (prev ? prev : message));
      }
    }
  }, [activeThreadId, canWrite, input, isChatBusy, sendMessage, userId]);

  const handleClearHistory = React.useCallback(async () => {
    if (!userId || isClearing || isChatBusy) return;
    try {
      await clearHistory();
      setActiveThreadId(null);
    } catch (clearError) {
      console.error('[assistant] clear history failed:', clearError);
    }
  }, [clearHistory, isChatBusy, isClearing, setActiveThreadId, userId]);

  const renderBackdrop = React.useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        opacity={0.45}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
    ),
    [],
  );

  if (!visible && !hasOpenedRef.current) {
    return null;
  }

  return (
    <BottomSheetModal
      ref={bottomSheetRef}
      accessible={false}
      index={0}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      enablePanDownToClose={true}
      enableContentPanningGesture={false}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustPan"
      backdropComponent={renderBackdrop}
      onDismiss={() => {
        hasOpenedRef.current = false;
        setShowThreadsDrawer(false);
        Keyboard.dismiss();
        onClose();
      }}
      backgroundStyle={{
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
      handleIndicatorStyle={{
        backgroundColor: colors.border,
        width: 40,
      }}
    >
      <View
        className="min-h-0 flex-1 overflow-hidden bg-app-surface dark:bg-app-surface-dark"
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
      >
          <AssistantPolicyModal gate={policyGate} onBack={onClose} />
          {/* Compact 1-Row Header (ChatGPT Mobile style) */}
          <View className="shrink-0 flex-row items-center justify-between border-b border-app-border px-4 pb-3 pt-1 dark:border-app-border-dark">
            <TouchableOpacity
              testID="assistant-history-button"
              onPress={() => setShowThreadsDrawer((prev) => !prev)}
              className="h-9 w-9 items-center justify-center rounded-full bg-app-surface-elevated dark:bg-app-surface-elevated-dark"
              accessibilityRole="button"
              accessibilityLabel="Mở lịch sử trò chuyện"
            >
              <Ionicons name="menu" size={18} color={colors.foreground} />
            </TouchableOpacity>

            <View className="mx-3 flex-1 items-center">
              <View className="flex-row items-center gap-1.5">
                <Text className="text-sm font-bold text-app-fg dark:text-app-fg-dark">
                  Trợ lý AI
                </Text>
                {currentUser?.privacySettings?.aiPolicy ===
                AiAssistantPolicy.RESTRICTED ? (
                  <View className="rounded-full bg-amber-500/15 px-1.5 py-0.5">
                    <Text className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                      Riêng tư
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                className="mt-0.5 text-[11px] text-app-muted-fg dark:text-app-muted-fg-dark"
              >
                {activeThread?.title || 'Cuộc trò chuyện mới'}
              </Text>
            </View>

            <View className="flex-row items-center gap-1.5">
              <TouchableOpacity
                testID="assistant-new-thread-button"
                disabled={!canWrite}
                onPress={() => {
                  setActiveProactiveContext(null);
                  setActiveThreadId('new');
                  setShowThreadsDrawer(false);
                }}
                className="h-9 w-9 items-center justify-center rounded-full bg-app-surface-elevated dark:bg-app-surface-elevated-dark"
                accessibilityRole="button"
                accessibilityLabel="Cuộc trò chuyện mới"
              >
                <Ionicons name="create-outline" size={18} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                testID="assistant-close-button"
                onPress={() => bottomSheetRef.current?.dismiss()}
                className="h-9 w-9 items-center justify-center rounded-full bg-app-surface-elevated dark:bg-app-surface-elevated-dark"
                accessibilityRole="button"
                accessibilityLabel="Đóng trợ lý AI"
              >
                <Ionicons name="close" size={18} color={colors.foreground} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Main Sheet Content */}
          <View className="relative min-h-0 flex-1 overflow-hidden">
            {error ? (
              <View className="mx-3 mt-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 dark:border-rose-500/30 dark:bg-rose-500/10">
                <Text className="text-xs text-rose-700 dark:text-rose-200">
                  {error.message || 'Không thể tải hội thoại với trợ lý.'}
                </Text>
                {isHistoryError ? (
                  <GhostButton
                    className="mt-1 h-8 self-start rounded-full"
                    onPress={() => {
                      resetError();
                      void retryHistory();
                    }}
                  >
                    <Text className="text-xs font-semibold text-rose-700 dark:text-rose-200">
                      Thử tải lại
                    </Text>
                  </GhostButton>
                ) : null}
              </View>
            ) : null}

            {activeProactiveContext ? (
              <View className="mx-3 mt-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/90 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/40">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <Ionicons name="sparkles" size={14} color="#6366f1" />
                    <Text className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                      Góc nhỏ lắng nghe
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setActiveProactiveContext(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Đóng gợi ý"
                  >
                    <Ionicons name="close" size={16} color="#64748b" />
                  </TouchableOpacity>
                </View>
                <Text className="mt-1.5 text-xs leading-5 text-slate-700 dark:text-slate-300">
                  {activeProactiveContext.promptContext}
                </Text>
                <View className="mt-2 flex-row flex-wrap gap-1.5">
                  {ASSISTANT_PROACTIVE_QUICK_PROMPTS.map((prompt) => (
                    <TouchableOpacity
                      key={prompt.text}
                      disabled={isChatBusy}
                      onPress={() => setInput(prompt.text)}
                      className={`rounded-full border border-indigo-300 bg-white px-2.5 py-1 dark:border-indigo-800 dark:bg-app-surface-dark ${
                        isChatBusy ? 'opacity-50' : ''
                      }`}
                    >
                      <Text className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                        {prompt.emoji} {prompt.text}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}

            <View className="min-h-0 flex-1 overflow-hidden">
              <AssistantMessageList
                proposalsDisabled={!canWrite}
                messages={messages}
                isLoading={isLoading}
                isResponding={isResponding}
                hasNextPage={hasNextPage}
                isFetchingNextPage={isFetchingNextPage}
                onFetchNextPage={() => {
                  void fetchNextPage();
                }}
                onActionNavigate={(targetPath) => {
                  bottomSheetRef.current?.dismiss();
                  router.push(targetPath as any);
                }}
                onStatusChange={updateProposalStatus}
                onProposalExecuted={(result: ExecuteActionResultDTO) => {
                  const keys = getQueryKeysToInvalidateForAssistantAction(
                    result.actionName,
                  );
                  for (const queryKey of keys) {
                    void queryClient.invalidateQueries({ queryKey });
                  }
                }}
                conversationId={activeThreadId ?? undefined}
                aiPolicy={currentUser?.privacySettings?.aiPolicy}
                grantedFullPolicyForMessageId={grantedFullPolicyForMessageId}
                onGrantFullPolicy={(messageId) => {
                  updateProfile.mutate(
                    {
                      privacySettings: {
                        ...currentUser?.privacySettings,
                        aiPolicy: AiAssistantPolicy.FULL,
                      },
                    },
                    {
                      onSuccess: () => {
                        setGrantedFullPolicyForMessageId(messageId);
                      },
                    },
                  );
                }}
                onRetryPolicyBlockedPrompt={(prompt) => {
                  if (!canWrite) return;
                  setGrantedFullPolicyForMessageId(null);
                  void sendMessage(prompt);
                }}
                onSelectPrompt={(prompt) => {
                  setInput(prompt);
                }}
              />
            </View>

            {/* Thread History Slide-In Drawer */}
            {showThreadsDrawer ? (
              <View className="absolute inset-0 z-20" pointerEvents="box-none">
                <Animated.View
                  entering={FadeIn.duration(180)}
                  exiting={FadeOut.duration(150)}
                  className="absolute inset-0 bg-black/40"
                >
                  <Pressable
                    className="flex-1"
                    onPress={() => setShowThreadsDrawer(false)}
                    accessibilityLabel="Đóng lịch sử"
                  />
                </Animated.View>
                <Animated.View
                  entering={SlideInLeft.duration(220)}
                  exiting={SlideOutLeft.duration(180)}
                  className="absolute bottom-0 left-0 top-0 w-[82%] border-r border-app-border bg-app-surface p-3.5 dark:border-app-border-dark dark:bg-app-surface-dark"
                >
                  <View className="mb-3 flex-row items-center justify-between border-b border-app-border pb-2.5 dark:border-app-border-dark">
                    <Text className="text-xs font-bold text-app-fg dark:text-app-fg-dark">
                      Lịch sử ({threads.length}/20)
                    </Text>
                    <TouchableOpacity
                      disabled={!canWrite}
                      onPress={() => {
                        setActiveProactiveContext(null);
                        setActiveThreadId('new');
                        setShowThreadsDrawer(false);
                      }}
                    >
                      <Text className="text-xs font-semibold text-sky-500">
                        + Tạo mới
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <ScrollView
                    className="flex-1"
                    showsVerticalScrollIndicator={false}
                  >
                    {groupedThreads.length === 0 ? (
                      <Text className="py-6 text-center text-xs text-app-muted-fg">
                        Chưa có cuộc trò chuyện nào được lưu.
                      </Text>
                    ) : (
                      groupedThreads.map((group) => (
                        <View key={group.key} className="mb-3">
                          <Text className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-app-muted-fg">
                            {group.label}
                          </Text>
                          {group.items.map((thread) => {
                            const isActive = activeThreadId === thread.id;
                            return (
                              <TouchableOpacity
                                key={thread.id}
                                onPress={() => {
                                  setActiveProactiveContext(null);
                                  setActiveThreadId(thread.id);
                                  setShowThreadsDrawer(false);
                                }}
                                className={`mb-1 flex-row items-center justify-between rounded-xl px-2.5 py-2 ${
                                  isActive
                                    ? 'bg-sky-500/15'
                                    : 'bg-app-surface-elevated dark:bg-app-surface-elevated-dark'
                                }`}
                              >
                                <View className="flex-1 pr-2">
                                  <Text
                                    numberOfLines={1}
                                    className={`text-xs font-medium ${
                                      isActive
                                        ? 'text-sky-600 dark:text-sky-400'
                                        : 'text-app-fg dark:text-app-fg-dark'
                                    }`}
                                  >
                                    {thread.title || 'Cuộc trò chuyện mới'}
                                  </Text>
                                </View>
                                <TouchableOpacity
                                  testID="assistant-thread-delete-button"
                                  onPress={() => {
                                    void deleteThread(thread.id);
                                    if (activeThreadId === thread.id) {
                                      setActiveThreadId(null);
                                    }
                                  }}
                                  className="p-1"
                                  accessibilityLabel="Xóa cuộc trò chuyện"
                                >
                                  <AntDesign
                                    name="delete"
                                    size={12}
                                    color="#94a3b8"
                                  />
                                </TouchableOpacity>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      ))
                    )}
                  </ScrollView>

                  <View className="mt-2 border-t border-[#F1F5F9] pt-2 dark:border-app-border-dark">
                    <TouchableOpacity
                      testID="assistant-disclaimer-button"
                      accessibilityRole="button"
                      onPress={() => {
                        setShowThreadsDrawer(false);
                        requestAnimationFrame(() =>
                          policyGate.setReviewing(true),
                        );
                      }}
                      className="mb-2 min-h-10 flex-row items-center gap-2 border-b border-[#F1F5F9] px-1 pb-2 dark:border-app-border-dark"
                    >
                      <Ionicons
                        name="information-circle-outline"
                        size={16}
                        color={resolvedTheme === 'dark' ? '#94A3B8' : '#64748B'}
                      />
                      <Text
                        className="text-[13px] font-medium text-slate-600 dark:text-slate-300"
                        numberOfLines={1}
                      >
                        Giới hạn trách nhiệm của Trợ lý AI
                      </Text>
                    </TouchableOpacity>
                    {threads.length > 0 ? (
                      <TouchableOpacity
                        onPress={() => {
                          void handleClearHistory();
                          setShowThreadsDrawer(false);
                        }}
                        className="pt-1"
                      >
                        <Text className="text-center text-xs font-semibold text-rose-500">
                          Xóa toàn bộ lịch sử & hồ sơ AI
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </Animated.View>
              </View>
            ) : null}

            {/* Crisis Proactive Confirmation Overlay */}
            {canWrite && showCrisisConfirm ? (
              <View className="absolute inset-0 z-30 items-center justify-center bg-black/60 p-5">
                <View className="w-full max-w-xs rounded-2xl border border-app-border bg-app-surface p-4 dark:border-app-border-dark dark:bg-app-surface-dark">
                  <View className="mx-auto mb-2 h-10 w-10 items-center justify-center rounded-full bg-indigo-500/15">
                    <Ionicons name="sparkles" size={20} color="#6366f1" />
                  </View>
                  <Text className="text-center text-sm font-bold text-app-fg dark:text-app-fg-dark">
                    Mở phiên hỗ trợ tâm lý mới?
                  </Text>
                  <Text className="mt-1 text-center text-xs leading-4 text-app-muted-fg">
                    Bạn vừa chọn một gợi ý hỗ trợ cảm xúc mới. Cuộc trò chuyện hiện tại sẽ được lưu an toàn vào lịch sử.
                  </Text>
                  <View className="mt-4 flex-row gap-2">
                    <TouchableOpacity
                      className="flex-1 items-center justify-center rounded-xl border border-app-border py-2.5 dark:border-app-border-dark"
                      onPress={() => {
                        setShowCrisisConfirm(false);
                        setPendingCrisisContext(null);
                      }}
                    >
                      <Text className="text-xs font-semibold text-app-fg dark:text-app-fg-dark">
                        Ở lại phiên này
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      className="flex-1 items-center justify-center rounded-xl bg-indigo-600 py-2.5"
                      onPress={() => {
                        setShowCrisisConfirm(false);
                        setActiveProactiveContext(pendingCrisisContext);
                        setActiveThreadId('new');
                        setPendingCrisisContext(null);
                        setInput('');
                      }}
                    >
                      <Text className="text-xs font-semibold text-white">
                        Mở phiên mới
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ) : null}
          </View>

          {/* Composer Footer */}
          {canWrite && (
            <View className="shrink-0 border-t border-app-border bg-app-surface px-3 pt-2.5 dark:border-app-border-dark dark:bg-app-surface-dark">
              <View className="flex-row items-end gap-2">
                <View className="flex-1 rounded-3xl border border-app-border bg-app-surface-elevated px-4 py-2 dark:border-app-border-dark dark:bg-app-surface-elevated-dark">
                  <BottomSheetTextInput
                    testID="assistant-input"
                    multiline
                    value={input}
                    onChangeText={setInput}
                    placeholder="Hỏi trợ lý Sentimeta AI..."
                    placeholderTextColor="#6b8aa1"
                    style={{
                      minHeight: 28,
                      maxHeight: 110,
                      fontSize: 14,
                      color: colors.foreground,
                      paddingTop: 2,
                      paddingBottom: 2,
                    }}
                    editable={!isChatBusy}
                    returnKeyType="send"
                    onSubmitEditing={() => {
                      void handleSend();
                    }}
                  />
                </View>
                <TouchableOpacity
                  testID="assistant-send-button"
                  disabled={!input.trim() || isChatBusy}
                  onPress={() => {
                    void handleSend();
                  }}
                  className={`h-11 w-11 items-center justify-center rounded-full ${
                    !input.trim() || isChatBusy
                      ? 'bg-slate-200 dark:bg-slate-800'
                      : 'bg-app-primary dark:bg-app-primary-dark'
                  }`}
                  accessibilityRole="button"
                  accessibilityLabel="Gửi tin nhắn"
                >
                  <AntDesign
                    name="send"
                    size={16}
                    color={!input.trim() || isChatBusy ? '#94a3b8' : '#ffffff'}
                  />
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
    </BottomSheetModal>
  );
}
