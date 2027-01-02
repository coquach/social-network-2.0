'use client';

import {
  AiAssistantPolicy,
  filterAssistantNavigateActions,
  getAssistantMessageActions,
  getAssistantMessageCards,
  getAssistantProposeActions,
  getPolicyBlockBannerState,
  type ChatbotHistoryMessageDTO,
  type ProactiveCheckinContext,
} from '@repo/shared';
import { Bot, Check, Copy, Loader2, RotateCcw } from 'lucide-react';
import React, { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ActionConfirmationCard } from './action-confirmation-card';
import { AssistantActionButtons } from './assistant-action-buttons';
import { AssistantCards } from './assistant-cards';
import { AssistantEmptyState } from './assistant-empty-state';
import { AssistantMarkdown } from './assistant-markdown';
import { AssistantPolicyBanner } from './assistant-policy-banner';

export interface AssistantMessageListProps {
  proposalsDisabled?: boolean;
  messages: ChatbotHistoryMessageDTO[];
  isLoading: boolean;
  isResponding: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onFetchNextPage: () => void;
  activeThreadId: string | null;
  activeProactiveContext: ProactiveCheckinContext | null;
  userAiPolicy?: AiAssistantPolicy;
  isUpdatingProfile: boolean;
  grantedFullPolicyForMessageId: string | null;
  policyRetryTarget: { messageId: string; userPrompt: string } | null;
  onSelectPrompt: (text: string) => void;
  onNavigate: (href: string) => void;
  onProposalExecuted: (result: { actionName: string }) => void;
  onProposalStatusChange: (
    key: string,
    status: 'idle' | 'executing' | 'success' | 'cancelled' | 'error',
    message?: string,
  ) => void;
  onRetryPolicyPrompt: () => void;
  onToggleFullPolicy: (messageId: string, enabled: boolean) => Promise<void>;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  variant?: 'widget' | 'workspace';
}

export function AssistantMessageList({
  proposalsDisabled = false,
  messages,
  isLoading,
  isResponding,
  hasNextPage,
  isFetchingNextPage,
  onFetchNextPage,
  activeThreadId,
  activeProactiveContext,
  userAiPolicy,
  isUpdatingProfile,
  grantedFullPolicyForMessageId,
  policyRetryTarget,
  onSelectPrompt,
  onNavigate,
  onProposalExecuted,
  onProposalStatusChange,
  onRetryPolicyPrompt,
  onToggleFullPolicy,
  scrollRef,
  variant = 'widget',
}: AssistantMessageListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const isWorkspace = variant === 'workspace';

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      toast.success('Đã sao chép phản hồi');
    } catch {
      toast.error('Không thể sao chép phản hồi');
    }
  };

  return (
    <div
      ref={scrollRef}
      data-testid="assistant-message-list"
      className={`flex-1 overflow-y-auto app-scroll ${
        isWorkspace ? 'px-4 py-6 sm:px-6' : 'px-5 py-4'
      }`}
    >
      <div
        className={`${
          isWorkspace ? 'mx-auto w-full max-w-3xl space-y-6' : 'space-y-4'
        }`}
      >
        {/* Load more previous messages button */}
        {hasNextPage && (
          <div className="flex justify-center pt-1">
            <Button
              variant="outline"
              size="sm"
              onClick={onFetchNextPage}
              disabled={isFetchingNextPage}
              className="h-7 rounded-full text-xs cursor-pointer"
            >
              {isFetchingNextPage ? (
                <Loader2 size={12} className="mr-1.5 animate-spin" />
              ) : (
                <RotateCcw size={12} className="mr-1.5" />
              )}
              Tải thêm tin nhắn cũ
            </Button>
          </div>
        )}

        {/* Loading skeleton */}
        {isLoading && messages.length === 0 && (
          <div className="flex h-48 items-center justify-center gap-2 text-muted-foreground">
            <Loader2 size={20} className="animate-spin text-primary" />
            <span className="text-sm">Đang tải cuộc trò chuyện...</span>
          </div>
        )}

        {/* Empty state */}
        {!isLoading && messages.length === 0 && (
          <AssistantEmptyState
            activeProactiveContext={activeProactiveContext}
            onSelectPrompt={onSelectPrompt}
            variant={variant}
          />
        )}

        {/* Message items */}
        {messages.map((msg) => {
          if (msg.role === 'system') {
            return (
              <div
                key={msg.id}
                className="my-3 flex items-center justify-center px-4"
              >
                <div className="h-[1px] flex-1 bg-border/60" />
                <span className="mx-3 rounded-full bg-muted/30 px-2.5 py-1 text-center text-[11px] italic text-muted-foreground/80">
                  {msg.content}
                </span>
                <div className="h-[1px] flex-1 bg-border/60" />
              </div>
            );
          }

          const isUser = msg.role === 'user';
          const isPendingAssistant = !isUser && msg.metadata?.isPending === true;

          if (isPendingAssistant && !msg.content) {
            return null;
          }

          const cards = !isUser ? getAssistantMessageCards(msg.metadata) : [];
          const proposals = !isUser
            ? getAssistantProposeActions(msg.metadata)
            : [];
          const bannerState = !isUser
            ? getPolicyBlockBannerState(msg.content, msg.metadata, userAiPolicy)
            : null;
          const showRetryAfterGrant =
            !isUser &&
            userAiPolicy === AiAssistantPolicy.FULL &&
            grantedFullPolicyForMessageId === msg.id &&
            policyRetryTarget?.messageId === msg.id;
          const navActions = !isUser
            ? filterAssistantNavigateActions(
                getAssistantMessageActions(msg.metadata),
                bannerState,
                showRetryAfterGrant,
              )
            : [];

          return (
            <div
              key={msg.id}
              data-testid="assistant-message-item"
              data-role={msg.role}
              className={`flex items-start gap-3 ${
                isUser ? 'justify-end' : 'justify-start'
              }`}
            >
              {!isUser && (
                <div
                  className={`mt-0.5 flex shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary ${
                    isWorkspace ? 'h-8 w-8' : 'h-7 w-7'
                  }`}
                >
                  <Bot size={isWorkspace ? 16 : 15} />
                </div>
              )}

              <div
                className={`${
                  isUser
                    ? isWorkspace
                      ? 'max-w-[75%] rounded-3xl rounded-br-sm bg-primary px-4 py-3 text-primary-foreground shadow-xs'
                      : 'max-w-[85%] rounded-2xl rounded-br-xs bg-primary px-4 py-3 text-primary-foreground shadow-xs'
                    : isWorkspace
                      ? 'min-w-0 flex-1 py-0.5'
                      : 'max-w-[85%] rounded-2xl rounded-bl-xs border border-border bg-card px-4 py-3 shadow-xs'
                }`}
              >
                {isUser ? (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed select-text">
                    {msg.content}
                  </p>
                ) : (
                  <>
                    <AssistantMarkdown content={msg.content} />
                    <AssistantCards cards={cards} onNavigate={onNavigate} />
                    <ActionConfirmationCard
                      proposals={proposalsDisabled ? [] : proposals}
                      conversationId={
                        msg.conversationId || activeThreadId || undefined
                      }
                      onExecuted={onProposalExecuted}
                      onStatusChange={onProposalStatusChange}
                    />
                    <AssistantActionButtons
                      actions={navActions}
                      variant={cards.length > 0 ? 'secondary' : 'default'}
                      onNavigate={onNavigate}
                    />
                    <AssistantPolicyBanner
                      bannerState={bannerState}
                      showRetryAfterGrant={showRetryAfterGrant}
                      userAiPolicy={userAiPolicy}
                      isUpdatingProfile={isUpdatingProfile}
                      isResponding={isResponding}
                      onRetryPrompt={onRetryPolicyPrompt}
                      onToggleFullPolicy={(enabled) =>
                        onToggleFullPolicy(msg.id, enabled)
                      }
                    />
                    {msg.sources.length > 0 && (
                      <div className="mt-3 border-t border-border/50 pt-2.5">
                        <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                          Nguồn tham khảo
                        </p>
                        <ol className="space-y-1">
                          {msg.sources.map((source, index) => (
                            <li
                              key={`${source.type}:${source.id}:${index}`}
                              className="text-[11px] text-muted-foreground"
                            >
                              <span className="mr-1 font-medium text-foreground/70">
                                [{index + 1}]
                              </span>
                              {source.title ||
                                source.source ||
                                `${source.type}: ${source.id}`}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                    {msg.metadata?.isPending !== true && (
                      <div
                        className={`mt-2 flex items-center ${
                          isWorkspace
                            ? 'justify-start pt-1'
                            : 'justify-end border-t border-border/50 pt-2'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-muted-foreground transition hover:bg-muted hover:text-foreground cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check size={12} className="text-emerald-500" />
                              <span>Đã chép</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>Sao chép</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}

        {/* Responding indicator */}
        {isResponding && (
          <div
            data-testid="assistant-responding"
            role="status"
            aria-label="Trợ lý đang trả lời"
            className="flex items-start justify-start gap-3"
          >
            <div
              className={`mt-0.5 flex shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary ${
                isWorkspace ? 'h-8 w-8' : 'h-7 w-7'
              }`}
            >
              <Bot size={isWorkspace ? 16 : 15} />
            </div>
            <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-xs border border-border bg-card px-4 py-3 text-muted-foreground shadow-xs">
              <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-primary" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
