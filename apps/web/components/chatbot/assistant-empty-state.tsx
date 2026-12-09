'use client';

import {
  ASSISTANT_PROACTIVE_QUICK_PROMPTS,
  ASSISTANT_QUICK_PROMPTS,
  type ProactiveCheckinContext,
} from '@repo/shared';
import { Bot, Sparkles } from 'lucide-react';
import React from 'react';

export interface AssistantEmptyStateProps {
  activeProactiveContext: ProactiveCheckinContext | null;
  onSelectPrompt: (text: string) => void;
  variant?: 'widget' | 'workspace';
}

export function AssistantEmptyState({
  activeProactiveContext,
  onSelectPrompt,
  variant = 'widget',
}: AssistantEmptyStateProps) {
  const isWorkspace = variant === 'workspace';
  const prompts = activeProactiveContext
    ? ASSISTANT_PROACTIVE_QUICK_PROMPTS
    : ASSISTANT_QUICK_PROMPTS;

  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${
        isWorkspace ? 'mx-auto w-full max-w-2xl px-4 py-12' : 'py-6'
      }`}
    >
      {activeProactiveContext ? (
        <>
          <div
            className={`mb-4 flex items-center justify-center rounded-2xl bg-gradient-to-tr from-indigo-500/20 via-purple-500/20 to-pink-500/20 text-indigo-600 shadow-inner dark:text-indigo-400 ${
              isWorkspace ? 'h-16 w-16' : 'h-14 w-14'
            }`}
          >
            <Sparkles size={isWorkspace ? 32 : 28} />
          </div>
          <h3
            className={`font-semibold text-foreground ${
              isWorkspace ? 'text-xl' : 'text-sm'
            }`}
          >
            Góc nhỏ lắng nghe
          </h3>
          <p
            className={`mt-2 leading-relaxed text-muted-foreground ${
              isWorkspace ? 'max-w-lg text-sm' : 'max-w-[300px] text-xs'
            }`}
          >
            {activeProactiveContext.promptContext}
          </p>
        </>
      ) : (
        <>
          <div
            className={`mb-4 flex items-center justify-center rounded-2xl bg-gradient-to-tr from-primary/20 to-accent/20 text-primary shadow-inner ${
              isWorkspace ? 'h-16 w-16' : 'h-14 w-14'
            }`}
          >
            <Bot size={isWorkspace ? 32 : 28} />
          </div>
          <h3
            className={`font-semibold text-foreground ${
              isWorkspace ? 'text-2xl tracking-tight' : 'text-sm'
            }`}
          >
            Xin chào! Tôi có thể giúp gì cho bạn?
          </h3>
          <p
            className={`mt-1.5 text-muted-foreground ${
              isWorkspace ? 'max-w-md text-sm' : 'max-w-[280px] text-xs'
            }`}
          >
            Hãy chia sẻ cảm xúc, tìm kiếm bài viết, bạn bè hoặc nhờ tôi hướng dẫn các tính năng của Sentimeta.
          </p>
        </>
      )}

      <div
        className={`mt-6 w-full ${
          isWorkspace ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2' : 'space-y-2'
        }`}
      >
        {!isWorkspace && (
          <p className="pl-1 text-left text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {activeProactiveContext ? 'Gợi ý trò chuyện:' : 'Gợi ý câu hỏi:'}
          </p>
        )}
        {prompts.map((prompt, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onSelectPrompt(prompt.text)}
            className={`group flex w-full items-center gap-2.5 rounded-2xl border text-left transition cursor-pointer ${
              activeProactiveContext
                ? 'border-indigo-200/60 bg-card hover:bg-indigo-50/50 dark:border-indigo-900/40 dark:hover:bg-indigo-950/30'
                : 'border-border/70 bg-card hover:border-primary/40 hover:bg-accent/35'
            } ${isWorkspace ? 'p-3.5 text-sm shadow-xs' : 'p-2.5 text-xs'}`}
          >
            <span
              className={`shrink-0 transition-transform group-hover:scale-110 ${
                isWorkspace ? 'text-lg' : 'text-base'
              }`}
            >
              {prompt.emoji}
            </span>
            <span
              className={`flex-1 text-foreground ${
                isWorkspace ? 'line-clamp-2 leading-snug' : 'line-clamp-1'
              }`}
            >
              {prompt.text}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
