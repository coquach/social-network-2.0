'use client';

import { Sparkles, X } from 'lucide-react';
import React from 'react';
import { ASSISTANT_NUDGE_COPY } from './assistant-nudge-utils';

export interface AssistantInlineNudgeBannerProps {
  isCrisis?: boolean;
  variant: 'widget' | 'workspace';
  onAccept: () => void;
  onDismiss: () => void;
}

export function AssistantInlineNudgeBanner({
  isCrisis = false,
  variant,
  onAccept,
  onDismiss,
}: AssistantInlineNudgeBannerProps) {
  const inner = (
    <>
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
          isCrisis
            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
            : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
        }`}
      >
        <Sparkles size={11} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="leading-relaxed text-foreground/90">
          {ASSISTANT_NUDGE_COPY.activeThread}
        </p>
        <button
          type="button"
          onClick={onAccept}
          className={`mt-1 inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer ${
            isCrisis
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-indigo-600 dark:text-indigo-400'
          }`}
        >
          Mở cuộc trò chuyện mới →
        </button>
      </div>
      <button
        type="button"
        aria-label="Đóng gợi ý"
        onClick={onDismiss}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10 cursor-pointer"
      >
        <X size={12} />
      </button>
    </>
  );

  const surfaceClass = isCrisis
    ? 'border-rose-200/80 bg-rose-50/80 dark:border-rose-900/50 dark:bg-rose-950/30'
    : 'border-indigo-200/80 bg-indigo-50/80 dark:border-indigo-900/50 dark:bg-indigo-950/30';

  if (variant === 'workspace') {
    return (
      <div
        role="region"
        aria-label="Gợi ý hỗ trợ cảm xúc"
        className={`shrink-0 border-b px-4 py-2.5 text-xs ${surfaceClass}`}
      >
        <div className="mx-auto flex w-full max-w-3xl items-start gap-2.5">
          {inner}
        </div>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Gợi ý hỗ trợ cảm xúc"
      className={`flex shrink-0 items-start gap-2.5 border-b px-4 py-2.5 text-xs ${surfaceClass}`}
    >
      {inner}
    </div>
  );
}
