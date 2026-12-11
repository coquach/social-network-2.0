'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';

interface GroupTagsInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  disabled?: boolean;
  maxTags?: number;
}

export const GroupTagsInput = ({
  value,
  onChange,
  disabled = false,
  maxTags = 15,
}: GroupTagsInputProps) => {
  const [draft, setDraft] = useState('');

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#+/, '');
    if (!cleaned || disabled) return;
    if (value.length >= maxTags) return;
    if (value.some((tag) => tag.toLowerCase() === cleaned.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...value, cleaned.slice(0, 50)]);
    setDraft('');
  };

  const removeTag = (tagToRemove: string) => {
    if (disabled) return;
    onChange(value.filter((tag) => tag !== tagToRemove));
  };

  return (
    <div className="space-y-2">
      {!disabled && (
        <div className="flex items-center gap-2">
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                addTag(draft);
              }
            }}
            placeholder="Nhập từ khóa chủ đề (ví dụ: tâm lý, chia sẻ, chill)..."
            disabled={value.length >= maxTags}
            className="rounded-xl"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => addTag(draft)}
            disabled={!draft.trim() || value.length >= maxTags}
            className="shrink-0 rounded-xl"
          >
            <Plus className="h-4 w-4" />
            Thêm
          </Button>
        </div>
      )}

      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full border not-dark:border-slate-200 not-dark:bg-slate-100 px-2.5 py-0.5 text-xs font-medium not-dark:text-slate-700 dark:border-border dark:bg-muted dark:text-foreground"
            >
              #{tag}
              {!disabled && (
                <button
                  type="button"
                  onClick={() => removeTag(tag)}
                  className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-white/[0.08] dark:hover:text-foreground"
                  aria-label={`Xóa tag ${tag}`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      <p className="text-[11px] text-muted-foreground">
        Tối đa {maxTags} thẻ chủ đề ({value.length}/{maxTags}). Nhấn Enter hoặc dấu phẩy để thêm.
      </p>
    </div>
  );
};
