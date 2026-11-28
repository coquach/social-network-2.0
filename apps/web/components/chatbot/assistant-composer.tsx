'use client';

import { Loader2, Send } from 'lucide-react';
import React from 'react';
import { Button } from '@/components/ui/button';

export interface AssistantComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  variant?: 'widget' | 'workspace';
  placeholder?: string;
}

export function AssistantComposer({
  value,
  onChange,
  onSend,
  disabled,
  textareaRef,
  variant = 'widget',
  placeholder = 'Hỏi trợ lý Sentimeta AI...',
}: AssistantComposerProps) {
  const isWorkspace = variant === 'workspace';

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <div
      className={`shrink-0 ${
        isWorkspace
          ? 'bg-background px-4 pb-4 pt-2 sm:px-6'
          : 'border-t border-border bg-card/60 p-3.5 backdrop-blur-md'
      }`}
    >
      <div className={isWorkspace ? 'mx-auto w-full max-w-3xl' : ''}>
        <div
          className={`flex items-end gap-2 border border-border bg-background transition focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/10 ${
            isWorkspace
              ? 'rounded-3xl p-2.5 pl-4 shadow-sm'
              : 'rounded-2xl p-2 shadow-xs'
          }`}
        >
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => {
              onChange(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(
                e.target.scrollHeight,
                isWorkspace ? 180 : 120,
              )}px`;
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            rows={1}
            disabled={disabled}
            className={`flex-1 resize-none border-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-hidden disabled:opacity-50 ${
              isWorkspace ? 'max-h-[180px] py-1.5' : 'max-h-[120px] px-2 py-1'
            }`}
          />
          <Button
            type="button"
            size="icon"
            onClick={onSend}
            disabled={!value.trim() || disabled}
            className={`shrink-0 cursor-pointer ${
              isWorkspace ? 'h-9 w-9 rounded-full' : 'h-8 w-8 rounded-xl'
            }`}
            aria-label="Gửi tin nhắn"
          >
            {disabled ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Send size={16} />
            )}
          </Button>
        </div>
        <p className="mt-2 text-center text-[10px] text-muted-foreground">
          Sentimeta AI là trợ lý đồng hành cảm xúc, không thay thế chẩn đoán y tế.
        </p>
      </div>
    </div>
  );
}
