'use client';

import { useAuth } from '@clerk/nextjs';
import {
  AiAssistantPolicy,
  type ProactiveCheckinContext,
  findLatestPolicyBlockedRetryTarget,
  getQueryKeysToInvalidateForAssistantAction,
  queryKeys,
  resolveSurfaceFromPathname,
  useAssistantPolicyGate,
  useAssistantChatSession,
  useAssistantConversations,
  useAssistantStore,
  useUpdateProfile,
  useUser,
} from '@repo/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  History,
  Maximize2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useClickOutside } from '@/hooks/use-click-outside';
import { AssistantPolicyDialog } from '@/components/policies/assistant-policy-dialog';
import { AssistantComposer } from './assistant-composer';
import { AssistantDialogs, ProactiveSwitchModal } from './assistant-dialogs';
import {
  BUTTON_SIZE,
  AssistantFloatingButton,
  type AssistantNudgeBannerProps,
  type FloatingPosition,
} from './assistant-floating-button';
import { AssistantInlineNudgeBanner } from './assistant-inline-nudge-banner';
import { AssistantMessageList } from './assistant-message-list';
import {
  ASSISTANT_NUDGE_COPY,
  resolveAssistantNudgeVariant,
} from './assistant-nudge-utils';
import { AssistantThreadList } from './assistant-thread-list';
import { useWebAssistantNudge } from './use-assistant-nudge';

const POPUP_WIDTH = 460;
const POPUP_HEIGHT = 660;
const POPUP_GAP = 12;

function getPopupCoords(buttonPos: FloatingPosition) {
  if (typeof window === 'undefined') {
    return {
      right: '24px',
      bottom: '96px',
      width: `${POPUP_WIDTH}px`,
      height: `${POPUP_HEIGHT}px`,
      transformOrigin: 'bottom right',
    };
  }

  const windowW = window.innerWidth;
  const windowH = window.innerHeight;

  if (windowW < 640) {
    return {
      left: '12px',
      right: '12px',
      top: '72px',
      bottom: '12px',
      width: 'auto',
      height: 'auto',
      transformOrigin: 'bottom center',
    };
  }

  const effectiveWidth = Math.min(POPUP_WIDTH, windowW - 32);
  const effectiveHeight = Math.min(POPUP_HEIGHT, windowH - 96);
  const isRightSide = buttonPos.x + BUTTON_SIZE / 2 > windowW / 2;

  let left = isRightSide
    ? buttonPos.x + BUTTON_SIZE - effectiveWidth
    : buttonPos.x;
  left = Math.max(16, Math.min(left, windowW - effectiveWidth - 16));

  let top = buttonPos.y - effectiveHeight - POPUP_GAP;
  let originY = 'bottom';

  if (top < 76) {
    top = buttonPos.y + BUTTON_SIZE + POPUP_GAP;
    originY = 'top';
    if (top + effectiveHeight > windowH - 16) {
      top = Math.max(76, windowH - effectiveHeight - 16);
    }
  }

  const originX = isRightSide ? 'right' : 'left';

  return {
    left: `${left}px`,
    top: `${top}px`,
    width: `${effectiveWidth}px`,
    height: `${effectiveHeight}px`,
    transformOrigin: `${originY} ${originX}`,
  };
}

export function AssistantSheet() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const isOnWorkspace = pathname?.startsWith('/assistant') ?? false;
  const isOnConversations = pathname?.startsWith('/conversations') ?? false;
  const hideFloatingWidget = isOnWorkspace || isOnConversations;

  const surface = useMemo(
    () => resolveSurfaceFromPathname(pathname || '/', 'web'),
    [pathname],
  );
  const { data: user } = useUser(userId ?? '');
  const { mutateAsync: updateProfile, isPending: isUpdatingProfile } =
    useUpdateProfile();

  const activeThreadId = useAssistantStore((s) => s.activeThreadId);
  const setActiveThreadId = useAssistantStore((s) => s.setActiveThreadId);
  const pendingProactiveContext = useAssistantStore(
    (s) => s.pendingProactiveContext,
  );
  const openRequestSeq = useAssistantStore((s) => s.openRequestSeq);
  const consumeProactiveContext = useAssistantStore(
    (s) => s.consumeProactiveContext,
  );
  const openWithProactiveContext = useAssistantStore(
    (s) => s.openWithProactiveContext,
  );

  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const [showThreadsDrawer, setShowThreadsDrawer] = useState(false);
  const [buttonPos, setButtonPos] = useState<FloatingPosition>({ x: 0, y: 0 });
  const [activeProactiveContext, setActiveProactiveContext] =
    useState<ProactiveCheckinContext | null>(null);
  const [pendingCrisisContext, setPendingCrisisContext] =
    useState<ProactiveCheckinContext | null>(null);
  const [showCrisisConfirm, setShowCrisisConfirm] = useState(false);
  const [grantedFullPolicyForMessageId, setGrantedFullPolicyForMessageId] =
    useState<string | null>(null);

  useEffect(() => {
    if (hideFloatingWidget && isOpen) {
      setIsOpen(false);
    }
  }, [hideFloatingWidget, isOpen]);

  useEffect(() => {
    setGrantedFullPolicyForMessageId(null);
  }, [activeThreadId]);

  const handleStartNewThread = useCallback(() => {
    if (userId) {
      queryClient.removeQueries({
        queryKey: queryKeys.chatbot.history(userId, 30, 'new'),
      });
    }
    setActiveProactiveContext(null);
    setActiveThreadId('new');
    setShowThreadsDrawer(false);
    setInput('');
  }, [queryClient, setActiveThreadId, userId]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const floatingButtonContainerRef = useRef<HTMLDivElement | null>(null);

  const widgetEnabled = isOpen && !isOnWorkspace;
  const policyGate = useAssistantPolicyGate(widgetEnabled);
  const { canWrite } = policyGate;

  const allowProactiveIntervention =
    user?.privacySettings?.allowProactiveIntervention !== false;

  const { activeNudge, dismissNudge } = useWebAssistantNudge({
    userId,
    enabled: !hideFloatingWidget,
    allowProactiveIntervention,
  });

  const {
    conversations: threads,
    deleteConversation: deleteThread,
    isDeleting,
    isLoading: isLoadingThreads,
  } = useAssistantConversations(
    userId ?? '',
    20,
    widgetEnabled || Boolean(activeNudge),
  );

  const isOnEmptyNewThread =
    !isLoadingThreads &&
    (threads.length === 0 || activeThreadId === 'new');

  const effectiveProactiveContext =
    activeProactiveContext ?? (isOnEmptyNewThread ? activeNudge : null);

  const effectiveSurface = useMemo(() => {
    if (!effectiveProactiveContext) return surface;
    return {
      ...surface,
      metadata: {
        chatbotPromptContext: effectiveProactiveContext.promptContext,
        interventionId: effectiveProactiveContext.interventionId,
      },
    };
  }, [surface, effectiveProactiveContext]);

  useEffect(() => {
    if (
      widgetEnabled &&
      activeThreadId === null &&
      !activeProactiveContext &&
      !pendingProactiveContext &&
      threads.length > 0
    ) {
      setActiveThreadId(threads[0].id);
    }
  }, [
    widgetEnabled,
    activeThreadId,
    activeProactiveContext,
    pendingProactiveContext,
    threads,
    setActiveThreadId,
  ]);

  const activeThread = useMemo(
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
    isSyncingHistory,
    isClearing,
    error,
    isHistoryError,
    retryHistory,
    resetError,
    updateProposalStatus,
  } = useAssistantChatSession(userId ?? '', {
    canSend: canWrite,
    limit: 30,
    enabled: widgetEnabled,
    surface: effectiveSurface,
    conversationId: activeThreadId ?? undefined,
    onConversationCreated: (newId) => setActiveThreadId(newId),
  });

  const policyRetryTarget = useMemo(
    () =>
      findLatestPolicyBlockedRetryTarget(
        historyMessages,
        user?.privacySettings?.aiPolicy,
      ),
    [historyMessages, user?.privacySettings?.aiPolicy],
  );

  const handleProposalExecuted = useCallback(
    (result: { actionName: string }) => {
      const keys = getQueryKeysToInvalidateForAssistantAction(
        result.actionName,
      );
      for (const queryKey of keys) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
    [queryClient],
  );

  // Handle proactive check-in when NOT on /assistant (Workspace handles it when on /assistant)
  useEffect(() => {
    if (isOnWorkspace) return;
    if (openRequestSeq > 0 && pendingProactiveContext) {
      if (pendingProactiveContext.target === 'workspace') return;
      dismissNudge(pendingProactiveContext);
      const isChatting =
        historyMessages.length > 0 || input.trim().length > 0 || isResponding;
      if (isOpen && isChatting && !pendingProactiveContext.skipSwitchConfirm) {
        setPendingCrisisContext(pendingProactiveContext);
        setShowCrisisConfirm(true);
        consumeProactiveContext();
      } else {
        setActiveProactiveContext(pendingProactiveContext);
        setActiveThreadId('new');
        setShowThreadsDrawer(false);
        setIsOpen(true);
        consumeProactiveContext();
      }
    }
  }, [
    isOnWorkspace,
    openRequestSeq,
    pendingProactiveContext,
    consumeProactiveContext,
    dismissNudge,
    isOpen,
    historyMessages.length,
    input,
    isResponding,
    setActiveThreadId,
  ]);

  useClickOutside(
    popupRef,
    (event: MouseEvent) => {
      if (floatingButtonContainerRef.current?.contains(event.target as Node)) {
        return;
      }
      setIsOpen(false);
    },
    widgetEnabled && !policyGate.show,
  );

  useEffect(() => {
    if (!widgetEnabled || policyGate.show) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [policyGate.show, widgetEnabled]);

  useEffect(() => {
    if (scrollRef.current && widgetEnabled) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [historyMessages, isResponding, widgetEnabled]);

  useEffect(() => {
    if (widgetEnabled) {
      const timer = setTimeout(() => textareaRef.current?.focus(), 150);
      return () => clearTimeout(timer);
    }
  }, [widgetEnabled]);

  const isChatBusy = isResponding || isSyncingHistory;

  const handleDismissNudge = useCallback(() => {
    dismissNudge();
  }, [dismissNudge]);

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || isChatBusy || !canWrite) return;
    const sent = await sendMessage(text);
    if (sent) {
      setInput('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      if (activeNudge && !activeProactiveContext && isOnEmptyNewThread) {
        handleDismissNudge();
      }
      setActiveProactiveContext(null);
    }
  }, [
    activeNudge,
    activeProactiveContext,
    canWrite,
    handleDismissNudge,
    input,
    isChatBusy,
    isOnEmptyNewThread,
    sendMessage,
  ]);

  const handleToggleFullPolicy = useCallback(
    async (messageId: string, enabled: boolean) => {
      try {
        await updateProfile({
          privacySettings: {
            ...user?.privacySettings,
            aiPolicy: enabled
              ? AiAssistantPolicy.FULL
              : AiAssistantPolicy.RESTRICTED,
          },
        });
        if (enabled) {
          setGrantedFullPolicyForMessageId(messageId);
        } else if (grantedFullPolicyForMessageId === messageId) {
          setGrantedFullPolicyForMessageId(null);
        }
        toast.success(
          enabled
            ? 'Đã cấp quyền Đầy đủ tính năng cho Trợ lý AI!'
            : 'Đã giới hạn quyền truy cập của Trợ lý AI.',
        );
      } catch {
        toast.error('Không thể cập nhật quyền riêng tư');
      }
    },
    [grantedFullPolicyForMessageId, updateProfile, user?.privacySettings],
  );

  const handleDeleteCurrentThread = async () => {
    if (activeThreadId && activeThreadId !== 'new') {
      try {
        await deleteThread(activeThreadId);
        setActiveThreadId(null);
        setShowClearConfirm(false);
        toast.success('Đã xóa cuộc trò chuyện');
      } catch {
        toast.error('Không thể xóa cuộc trò chuyện. Vui lòng thử lại.');
      }
    } else {
      try {
        await clearHistory();
        setShowClearConfirm(false);
        toast.success('Đã làm mới cuộc trò chuyện');
      } catch {
        toast.error('Không thể xóa lịch sử. Vui lòng thử lại.');
      }
    }
  };

  const handleClearAllHistory = async () => {
    try {
      await clearHistory();
      setActiveThreadId(null);
      setShowClearAllConfirm(false);
      setShowThreadsDrawer(false);
      toast.success('Đã xóa toàn bộ lịch sử và hồ sơ cá nhân');
    } catch {
      toast.error('Không thể xóa lịch sử. Vui lòng thử lại.');
    }
  };

  const handleExpandToWorkspace = () => {
    setIsOpen(false);
    if (effectiveProactiveContext) {
      openWithProactiveContext({
        ...effectiveProactiveContext,
        skipSwitchConfirm: true,
        target: 'workspace',
      });
      router.push('/assistant');
      return;
    }
    const href =
      activeThreadId && activeThreadId !== 'new'
        ? `/assistant?thread=${encodeURIComponent(activeThreadId)}`
        : '/assistant';
    router.push(href);
  };

  const handleAcceptNudge = useCallback(() => {
    if (!activeNudge) return;
    if (userId) {
      queryClient.removeQueries({
        queryKey: queryKeys.chatbot.history(userId, 30, 'new'),
      });
    }
    dismissNudge(activeNudge);
    setActiveProactiveContext(activeNudge);
    setActiveThreadId('new');
    setShowThreadsDrawer(false);
    setIsOpen(true);
  }, [activeNudge, dismissNudge, queryClient, setActiveThreadId, userId]);

  const handleToggleFloatingButton = useCallback(() => {
    setIsOpen((prev) => !prev);
  }, []);

  const showInlineActiveThreadNudge = Boolean(
    isOpen &&
      activeNudge &&
      !activeProactiveContext &&
      !isLoadingThreads &&
      !isOnEmptyNewThread,
  );

  const floatingNudge = useMemo<AssistantNudgeBannerProps | null>(() => {
    if (!activeNudge || isLoadingThreads) return null;
    const variant = resolveAssistantNudgeVariant({
      hasExistingThreads: threads.length > 0,
      activeThreadId,
      historyMessageCount: historyMessages.length,
    });
    return {
      message: ASSISTANT_NUDGE_COPY[variant],
      isCrisis: activeNudge.riskLevel === 'CRISIS',
      onAccept: handleAcceptNudge,
      onDismiss: handleDismissNudge,
    };
  }, [
    activeNudge,
    isLoadingThreads,
    threads.length,
    activeThreadId,
    historyMessages.length,
    handleAcceptNudge,
    handleDismissNudge,
  ]);

  const popupCoords = useMemo(() => getPopupCoords(buttonPos), [buttonPos]);

  if (hideFloatingWidget) {
    return null;
  }

  return (
    <>
      <AssistantFloatingButton
        isOpen={isOpen}
        onClick={handleToggleFloatingButton}
        onPositionChange={setButtonPos}
        containerRef={floatingButtonContainerRef}
        nudge={floatingNudge}
      />

      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={popupRef}
            role="dialog"
            aria-modal="true"
            aria-label="Trợ lý Sentimeta AI"
            initial={{ opacity: 0, scale: 0.88, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.88, y: 12 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            style={{
              position: 'fixed',
              zIndex: 50,
              ...popupCoords,
            }}
            className="flex flex-col overflow-hidden rounded-3xl border border-border/80 bg-background/95 shadow-2xl shadow-primary/15 backdrop-blur-xl"
          >
            {/* Widget Header */}
            <div className="flex shrink-0 flex-row items-center justify-between gap-2 space-y-0 border-b border-border bg-card/60 px-4 py-3.5 backdrop-blur-md">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-tr from-primary to-accent text-primary-foreground shadow-sm">
                  <Sparkles size={18} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="truncate text-sm font-bold text-foreground">
                      Sentimeta AI
                    </h2>
                    {user?.privacySettings?.aiPolicy ===
                      AiAssistantPolicy.RESTRICTED && (
                      <span className="rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                        Riêng tư
                      </span>
                    )}
                  </div>
                  <p className="max-w-[170px] truncate text-[11px] font-medium text-muted-foreground">
                    {activeThread?.title || 'Cuộc trò chuyện mới'}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full text-muted-foreground hover:bg-primary/10 hover:text-primary cursor-pointer"
                      onClick={() => setShowThreadsDrawer((prev) => !prev)}
                      aria-label="Lịch sử trò chuyện"
                    >
                      <History size={16} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Lịch sử trò chuyện</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full text-muted-foreground hover:bg-primary/10 hover:text-primary cursor-pointer"
                      disabled={!canWrite}
                      onClick={handleStartNewThread}
                      aria-label="Cuộc trò chuyện mới"
                    >
                      <Plus size={16} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Cuộc trò chuyện mới</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full text-muted-foreground hover:bg-primary/10 hover:text-primary cursor-pointer"
                      onClick={handleExpandToWorkspace}
                      aria-label="Mở toàn màn hình"
                    >
                      <Maximize2 size={15} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Mở toàn màn hình</TooltipContent>
                </Tooltip>
                {historyMessages.length > 0 && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                        onClick={() => setShowClearConfirm(true)}
                        aria-label="Xóa cuộc trò chuyện hiện tại"
                      >
                        <Trash2 size={15} />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      Xóa cuộc trò chuyện hiện tại
                    </TooltipContent>
                  </Tooltip>
                )}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                      onClick={() => setIsOpen(false)}
                      aria-label="Đóng cửa sổ"
                    >
                      <X size={17} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Đóng cửa sổ</TooltipContent>
                </Tooltip>
              </div>
            </div>

            {/* Thread History Drawer */}
            <AnimatePresence>
              {showThreadsDrawer && (
                <motion.div
                  key="threads-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-20 bg-black/40 backdrop-blur-[1px]"
                  onClick={() => setShowThreadsDrawer(false)}
                />
              )}
              {showThreadsDrawer && (
                <motion.div
                  key="threads-sheet"
                  role="dialog"
                  aria-label="Lịch sử trò chuyện"
                  initial={{ x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '-100%' }}
                  transition={{ type: 'spring', damping: 30, stiffness: 320 }}
                  className="absolute inset-y-0 left-0 z-30 flex w-[82%] max-w-[320px] flex-col border-r border-border bg-card px-3.5 py-3 shadow-2xl"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-border/50 pb-2.5">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <History size={13} className="text-primary" />
                      Lịch sử ({threads.length}/20)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canWrite}
                        onClick={handleStartNewThread}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                      >
                        <Plus size={12} />
                        Tạo mới
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowThreadsDrawer(false)}
                        className="rounded-full p-1 text-muted-foreground hover:bg-muted cursor-pointer"
                        aria-label="Đóng lịch sử"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="min-h-0 flex-1">
                    <AssistantThreadList
                      threads={threads}
                      activeThreadId={activeThreadId}
                      variant="widget"
                      onSelectThread={(threadId) => {
                        setActiveProactiveContext(null);
                        setActiveThreadId(threadId);
                        setShowThreadsDrawer(false);
                      }}
                      onDeleteThread={(threadId) => {
                        void deleteThread(threadId);
                        if (activeThreadId === threadId) {
                          setActiveThreadId(null);
                        }
                      }}
                      onRequestClearAll={() => setShowClearAllConfirm(true)}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Error Banner */}
            {error && (
              <div className="flex shrink-0 items-center justify-between border-b border-destructive/20 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
                <div className="flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>
                    {isHistoryError
                      ? 'Không thể tải lịch sử trò chuyện.'
                      : 'Không thể hoàn tất yêu cầu với trợ lý.'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {isHistoryError ? (
                    <button
                      type="button"
                      onClick={() => void retryHistory()}
                      className="font-medium underline hover:no-underline cursor-pointer"
                    >
                      Thử lại
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => resetError()}
                      className="hover:opacity-75 cursor-pointer"
                      aria-label="Bỏ qua"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Inline Active-Thread Nudge Banner */}
            {showInlineActiveThreadNudge && activeNudge && (
              <AssistantInlineNudgeBanner
                variant="widget"
                isCrisis={activeNudge.riskLevel === 'CRISIS'}
                onAccept={handleAcceptNudge}
                onDismiss={handleDismissNudge}
              />
            )}

            {/* Messages */}
            <AssistantMessageList
              proposalsDisabled={!canWrite}
              messages={historyMessages}
              isLoading={isLoading}
              isResponding={isResponding}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              onFetchNextPage={() => void fetchNextPage()}
              activeThreadId={activeThreadId}
              activeProactiveContext={effectiveProactiveContext}
              userAiPolicy={user?.privacySettings?.aiPolicy}
              isUpdatingProfile={isUpdatingProfile}
              grantedFullPolicyForMessageId={grantedFullPolicyForMessageId}
              policyRetryTarget={canWrite ? policyRetryTarget : null}
              onSelectPrompt={(text) => {
                setInput(text);
                textareaRef.current?.focus();
              }}
              onNavigate={(href) => {
                setIsOpen(false);
                router.push(href);
              }}
              onProposalExecuted={handleProposalExecuted}
              onProposalStatusChange={updateProposalStatus}
              onRetryPolicyPrompt={() => {
                if (!policyRetryTarget) return;
                setGrantedFullPolicyForMessageId(null);
                void sendMessage(policyRetryTarget.userPrompt);
              }}
              onToggleFullPolicy={handleToggleFullPolicy}
              scrollRef={scrollRef}
              variant="widget"
            />

            {/* Composer */}
            <AssistantPolicyDialog gate={policyGate} onBack={() => setIsOpen(false)} />
            <AssistantComposer
              value={input}
              onChange={setInput}
              onSend={() => void handleSend()}
              onReviewPolicy={() => policyGate.setReviewing(true)}
              showInput={canWrite}
              disabled={isChatBusy}
              textareaRef={textareaRef}
              variant="widget"
            />

            {/* Proactive Switch Confirmation */}
            <ProactiveSwitchModal
              open={canWrite && showCrisisConfirm}
              onStay={() => {
                setShowCrisisConfirm(false);
                setPendingCrisisContext(null);
              }}
              onSwitch={() => {
                setShowCrisisConfirm(false);
                setActiveProactiveContext(pendingCrisisContext);
                setActiveThreadId('new');
                setPendingCrisisContext(null);
                setInput('');
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <AssistantDialogs
        showDeleteCurrent={showClearConfirm}
        onShowDeleteCurrentChange={setShowClearConfirm}
        onConfirmDeleteCurrent={() => void handleDeleteCurrentThread()}
        isDeleting={isDeleting}
        isClearing={isClearing}
        showClearAll={showClearAllConfirm}
        onShowClearAllChange={setShowClearAllConfirm}
        onConfirmClearAll={() => void handleClearAllHistory()}
      />
    </>
  );
}
