'use client';

import {
  groupAssistantThreadsByTime,
  type AssistantConversationDTO,
} from '@repo/shared';
import { MessageSquare, Trash2 } from 'lucide-react';
import React, { useMemo } from 'react';

export interface AssistantThreadListProps {
  threads: AssistantConversationDTO[];
  activeThreadId: string | null;
  onSelectThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onRequestClearAll: () => void;
  variant?: 'widget' | 'workspace';
}

export function AssistantThreadList({
  threads,
  activeThreadId,
  onSelectThread,
  onDeleteThread,
  onRequestClearAll,
  variant = 'workspace',
}: AssistantThreadListProps) {
  const groupedThreads = useMemo(
    () => groupAssistantThreadsByTime(threads),
    [threads],
  );

  if (threads.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-3 py-8 text-center">
        <MessageSquare className="mb-2 h-6 w-6 text-muted-foreground/50" />
        <p className="text-xs text-muted-foreground">
          Chưa có cuộc trò chuyện nào được lưu.
        </p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-4 overflow-y-auto app-scroll pr-0.5">
        {groupedThreads.map((group) => (
          <div key={group.key} className="space-y-1">
            <p className="px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((thread) => {
                const isActive = activeThreadId === thread.id;
                return (
                  <div
                    key={thread.id}
                    data-testid="assistant-thread-item"
                    data-thread-id={thread.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectThread(thread.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectThread(thread.id);
                      }
                    }}
                    className={`group flex items-center justify-between rounded-xl px-2.5 py-2 text-left transition cursor-pointer ${
                      isActive
                        ? 'bg-primary/12 text-primary font-medium'
                        : 'text-foreground/90 hover:bg-muted/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <p className="truncate text-[13px] leading-snug">
                        {thread.title || 'Cuộc trò chuyện mới'}
                      </p>
                      {variant === 'widget' && (
                        <p className="mt-0.5 text-[10px] text-muted-foreground">
                          {new Date(
                            thread.lastMessageAt || thread.createdAt,
                          ).toLocaleDateString('vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                            day: '2-digit',
                            month: '2-digit',
                          })}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteThread(thread.id);
                      }}
                      className="rounded-lg p-1 text-muted-foreground opacity-0 transition hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                      aria-label={`Xóa ${thread.title || 'cuộc trò chuyện'}`}
                      title="Xóa cuộc trò chuyện"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 border-t border-border/60 pt-2.5">
        <button
          type="button"
          onClick={onRequestClearAll}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-destructive transition hover:bg-destructive/10 cursor-pointer"
        >
          <Trash2 size={13} />
          <span>Xóa toàn bộ lịch sử & hồ sơ AI</span>
        </button>
      </div>
    </div>
  );
}
