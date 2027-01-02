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
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { AssistantPolicyDialog } from '@/components/policies/assistant-policy-dialog';
import { AssistantComposer } from './assistant-composer';
import { AssistantDialogs, ProactiveSwitchModal } from './assistant-dialogs';
import { AssistantInlineNudgeBanner } from './assistant-inline-nudge-banner';
import { AssistantMessageList } from './assistant-message-list';
import { AssistantThreadList } from './assistant-thread-list';
import { useWebAssistantNudge } from './use-assistant-nudge';

export function AssistantWorkspace() {
  const policyGate = useAssistantPolicyGate(true);
  const { canWrite } = policyGate;
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const threadParam = searchParams?.get('thread') ?? null;

  const surface = useMemo(
    () => resolveSurfaceFromPathname(pathname || '/assistant', 'web'),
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

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [input, setInput] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);
  const [activeProactiveContext, setActiveProactiveContext] =
    useState<ProactiveCheckinContext | null>(null);
  const [pendingCrisisContext, setPendingCrisisContext] =
    useState<ProactiveCheckinContext | null>(null);
  const [showCrisisConfirm, setShowCrisisConfirm] = useState(false);
  const [grantedFullPolicyForMessageId, setGrantedFullPolicyForMessageId] =
    useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const updateThreadUrl = useCallback(
    (threadId: string | null) => {
      if (threadId && threadId !== 'new') {
        router.replace(`/assistant?thread=${encodeURIComponent(threadId)}`, {
          scroll: false,
        });
      } else {
        router.replace('/assistant', { scroll: false });
      }
    },
    [router],
  );

  // Apply deep links when the URL changes. Local selections update the store
  // before the router finishes updating the URL.
  useEffect(() => {
    if (threadParam) {
      setActiveThreadId(threadParam);
    }
  }, [threadParam, setActiveThreadId]);

  useEffect(() => {
    setGrantedFullPolicyForMessageId(null);
  }, [activeThreadId]);

  const allowProactiveIntervention =
    user?.privacySettings?.allowProactiveIntervention !== false;

  const { activeNudge, dismissNudge } = useWebAssistantNudge({
    userId,
    enabled: true,
    allowProactiveIntervention,
  });

  const {
    conversations: threads,
    deleteConversation: deleteThread,
    isDeleting,
    isLoading: isLoadingThreads,
  } = useAssistantConversations(userId ?? '', 20, Boolean(userId));

  const isOnEmptyNewThread =
    !isLoadingThreads &&
    (threads.length === 0 || activeThreadId === 'new');

  const effectiveProactiveContext =
    activeProactiveContext ?? (isOnEmptyNewThread ? activeNudge : null);

  // Auto-select latest thread if none selected and no URL param / proactive context
  useEffect(() => {
    if (
      !threadParam &&
      activeThreadId === null &&
      !activeProactiveContext &&
      !pendingProactiveContext &&
      threads.length > 0
    ) {
      setActiveThreadId(threads[0].id);
      updateThreadUrl(threads[0].id);
    }
  }, [
    threadParam,
    activeThreadId,
    activeProactiveContext,
    pendingProactiveContext,
    threads,
    setActiveThreadId,
    updateThreadUrl,
  ]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId),
    [threads, activeThreadId],
  );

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
    enabled: Boolean(userId),
    surface: effectiveSurface,
    conversationId: activeThreadId ?? undefined,
    onConversationCreated: (newId) => {
      setActiveThreadId(newId);
      updateThreadUrl(newId);
    },
  });

  const policyRetryTarget = useMemo(
    () =>
      findLatestPolicyBlockedRetryTarget(
        historyMessages,
        user?.privacySettings?.aiPolicy,
      ),
    [historyMessages, user?.privacySettings?.aiPolicy],
  );

  const handleStartNewThread = useCallback(() => {
    if (userId) {
      queryClient.removeQueries({
        queryKey: queryKeys.chatbot.history(userId, 30, 'new'),
      });
    }
    setActiveProactiveContext(null);
    setActiveThreadId('new');
    updateThreadUrl(null);
    setMobileSidebarOpen(false);
    setInput('');
    setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 60);
  }, [queryClient, setActiveThreadId, updateThreadUrl, userId]);

  const handleSelectThread = useCallback(
    (threadId: string) => {
      setActiveProactiveContext(null);
      setActiveThreadId(threadId);
      updateThreadUrl(threadId);
      setMobileSidebarOpen(false);
    },
    [setActiveThreadId, updateThreadUrl],
  );

  // Handle proactive check-in directly inside Workspace when user is already on /assistant
  useEffect(() => {
    if (openRequestSeq > 0 && pendingProactiveContext) {
      dismissNudge(pendingProactiveContext);
      const isChatting =
        historyMessages.length > 0 || input.trim().length > 0 || isResponding;
      if (isChatting && !pendingProactiveContext.skipSwitchConfirm) {
        setPendingCrisisContext(pendingProactiveContext);
        setShowCrisisConfirm(true);
        consumeProactiveContext();
      } else {
        setActiveProactiveContext(pendingProactiveContext);
        setActiveThreadId('new');
        updateThreadUrl(null);
        consumeProactiveContext();
      }
    }
  }, [
    openRequestSeq,
    pendingProactiveContext,
    consumeProactiveContext,
    dismissNudge,
    historyMessages.length,
    input,
    isResponding,
    setActiveThreadId,
    updateThreadUrl,
  ]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [historyMessages, isResponding]);

  const isChatBusy = isResponding || isSyncingHistory;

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
        dismissNudge();
      }
      setActiveProactiveContext(null);
    }
  }, [
    activeNudge,
    activeProactiveContext,
    canWrite,
    dismissNudge,
    input,
    isChatBusy,
    isOnEmptyNewThread,
    sendMessage,
  ]);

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
    updateThreadUrl(null);
    setMobileSidebarOpen(false);
  }, [
    activeNudge,
    dismissNudge,
    queryClient,
    setActiveThreadId,
    updateThreadUrl,
    userId,
  ]);

  const showInlineActiveThreadNudge = Boolean(
    activeNudge &&
      !activeProactiveContext &&
      !isLoadingThreads &&
      !isOnEmptyNewThread,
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

  const handleDeleteThreadById = useCallback(
    async (threadId: string) => {
      try {
        await deleteThread(threadId);
        if (activeThreadId === threadId) {
          setActiveThreadId('new');
          updateThreadUrl(null);
        }
        toast.success('Đã xóa cuộc trò chuyện');
      } catch {
        toast.error('Không thể xóa cuộc trò chuyện. Vui lòng thử lại.');
      }
    },
    [activeThreadId, deleteThread, setActiveThreadId, updateThreadUrl],
  );

  const handleDeleteCurrentThread = async () => {
    if (activeThreadId && activeThreadId !== 'new') {
      await handleDeleteThreadById(activeThreadId);
      setShowClearConfirm(false);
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
      setActiveThreadId('new');
      updateThreadUrl(null);
      setShowClearAllConfirm(false);
      setMobileSidebarOpen(false);
      toast.success('Đã xóa toàn bộ lịch sử và hồ sơ cá nhân');
    } catch {
      toast.error('Không thể xóa lịch sử. Vui lòng thử lại.');
    }
  };

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-background">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-border bg-card/50 transition-all duration-200 md:flex ${
          sidebarOpen ? 'w-[280px]' : 'w-0 overflow-hidden border-r-0'
        }`}
      >
        <div className="flex items-center justify-between border-b border-border/60 px-3.5 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-tr from-primary to-accent text-primary-foreground shadow-xs">
              <Sparkles size={14} />
            </div>
            <span className="text-sm font-bold text-foreground">
              Sentimeta AI
            </span>
          </div>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={() => setSidebarOpen(false)}
                aria-label="Thu gọn thanh bên"
              >
                <PanelLeftClose size={16} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">Thu gọn thanh bên</TooltipContent>
          </Tooltip>
        </div>

        <div className="p-3">
          <Button
            type="button"
            variant="outline"
            disabled={!canWrite}
            onClick={handleStartNewThread}
            className="h-10 w-full justify-start gap-2 rounded-xl border-border/80 bg-background text-sm font-medium shadow-xs hover:bg-accent/50 cursor-pointer"
          >
            <Plus size={16} className="text-primary" />
            <span>Cuộc trò chuyện mới</span>
          </Button>
        </div>

        <div className="min-h-0 flex-1 px-2.5 pb-3">
          <AssistantThreadList
            threads={threads}
            activeThreadId={activeThreadId}
            variant="workspace"
            onSelectThread={handleSelectThread}
            onDeleteThread={(id) => void handleDeleteThreadById(id)}
            onRequestClearAll={() => setShowClearAllConfirm(true)}
          />
        </div>
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <>
            <motion.div
              key="ws-mobile-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 top-16 z-30 bg-black/40 backdrop-blur-[1px] md:hidden"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <motion.aside
              key="ws-mobile-drawer"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              className="fixed bottom-0 left-0 top-16 z-40 flex w-[280px] flex-col border-r border-border bg-card shadow-2xl md:hidden"
            >
              <div className="flex items-center justify-between border-b border-border/60 px-3.5 py-3">
                <span className="text-sm font-bold text-foreground">
                  Lịch sử trò chuyện
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 rounded-lg cursor-pointer"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Đóng thanh bên"
                >
                  <X size={16} />
                </Button>
              </div>
              <div className="p-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={!canWrite}
                  onClick={handleStartNewThread}
                  className="h-10 w-full justify-start gap-2 rounded-xl text-sm font-medium cursor-pointer"
                >
                  <Plus size={16} className="text-primary" />
                  <span>Cuộc trò chuyện mới</span>
                </Button>
              </div>
              <div className="min-h-0 flex-1 px-2.5 pb-3">
                <AssistantThreadList
                  threads={threads}
                  activeThreadId={activeThreadId}
                  variant="workspace"
                  onSelectThread={handleSelectThread}
                  onDeleteThread={(id) => void handleDeleteThreadById(id)}
                  onRequestClearAll={() => setShowClearAllConfirm(true)}
                />
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Workspace Chat Column */}
      <section className="relative flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex h-13 shrink-0 items-center justify-between border-b border-border/60 bg-background/80 px-4 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2">
            {/* Mobile drawer toggle */}
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground md:hidden cursor-pointer"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Mở lịch sử trò chuyện"
            >
              <PanelLeftOpen size={17} />
            </Button>

            {/* Desktop expand sidebar toggle when collapsed */}
            {!sidebarOpen && (
              <div className="hidden items-center gap-1 md:flex">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                      onClick={() => setSidebarOpen(true)}
                      aria-label="Mở thanh bên"
                    >
                      <PanelLeftOpen size={17} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">Mở thanh bên</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-lg text-muted-foreground hover:text-primary cursor-pointer"
                      disabled={!canWrite}
                      onClick={handleStartNewThread}
                      aria-label="Cuộc trò chuyện mới"
                    >
                      <Plus size={17} />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    Cuộc trò chuyện mới
                  </TooltipContent>
                </Tooltip>
              </div>
            )}

            <h1 className="truncate text-sm font-semibold text-foreground">
              {activeThread?.title || 'Cuộc trò chuyện mới'}
            </h1>
            {user?.privacySettings?.aiPolicy ===
              AiAssistantPolicy.RESTRICTED && (
              <span className="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                Chế độ riêng tư
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {historyMessages.length > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                    onClick={() => setShowClearConfirm(true)}
                    aria-label="Xóa cuộc trò chuyện hiện tại"
                  >
                    <Trash2 size={15} />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  Xóa cuộc trò chuyện này
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </header>

        {/* Error Banner */}
        {error && (
          <div className="flex shrink-0 items-center justify-between border-b border-destructive/20 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
            <div className="mx-auto flex w-full max-w-3xl items-center justify-between">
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
          </div>
        )}

        {/* Inline Active-Thread Nudge Banner */}
        {showInlineActiveThreadNudge && activeNudge && (
          <AssistantInlineNudgeBanner
            variant="workspace"
            isCrisis={activeNudge.riskLevel === 'CRISIS'}
            onAccept={handleAcceptNudge}
            onDismiss={() => dismissNudge()}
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
          onNavigate={(href) => router.push(href)}
          onProposalExecuted={handleProposalExecuted}
          onProposalStatusChange={updateProposalStatus}
          onRetryPolicyPrompt={() => {
            if (!policyRetryTarget) return;
            setGrantedFullPolicyForMessageId(null);
            void sendMessage(policyRetryTarget.userPrompt);
          }}
          onToggleFullPolicy={handleToggleFullPolicy}
          scrollRef={scrollRef}
          variant="workspace"
        />

        {/* Composer */}
        <AssistantPolicyDialog gate={policyGate} onBack={() => router.replace('/')} />
        <AssistantComposer
          value={input}
          onChange={setInput}
          onSend={() => void handleSend()}
          onReviewPolicy={() => policyGate.setReviewing(true)}
          showInput={canWrite}
          disabled={isChatBusy}
          textareaRef={textareaRef}
          variant="workspace"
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
            updateThreadUrl(null);
            setPendingCrisisContext(null);
            setInput('');
          }}
        />
      </section>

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
    </div>
  );
}
