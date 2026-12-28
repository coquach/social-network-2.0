'use client';

import { TextCollapse } from '@/components/text-collapse';
import { useGroupPermissionContext } from '@/contexts/group-permission-context';
import { getGroupCategoryLabel } from '@repo/shared';
import { ChevronDown } from 'lucide-react';

export function GroupAbout() {
  const { group } = useGroupPermissionContext();

  if (!group) return null;

  const rules = group.rules?.trim();
  const rulesPreviewLength = Math.min(
    280,
    rules?.split('\n').slice(0, 2).join('\n').trimEnd().length ?? 0
  );
  const tags = group.tags?.filter(Boolean) ?? [];
  const content = (
    <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
        {group.description?.trim() || 'Chưa có mô tả'}
      </p>
      {(group.category || tags.length > 0) && (
        <div className="flex flex-wrap gap-2 [overflow-wrap:anywhere]">
          {group.category && (
            <span className="min-w-0 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
              {getGroupCategoryLabel(group.category)}
            </span>
          )}
          {tags.map((tag) => (
            <span key={tag} className="min-w-0 rounded-full bg-muted px-2.5 py-0.5 text-xs">
              #{tag}
            </span>
          ))}
        </div>
      )}
      {rules && (
        <div className="space-y-2 border-t border-border pt-4">
          <h3 className="font-semibold text-card-foreground">Nội quy nhóm</h3>
          <TextCollapse
            text={rules}
            maxLength={rulesPreviewLength}
            truncateAtWordBoundary
            textClassName="[overflow-wrap:anywhere]"
          />
        </div>
      )}
    </div>
  );

  return (
    <>
      <details className="group min-w-0 rounded-2xl border border-border bg-card text-card-foreground lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">
          Giới thiệu nhóm
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 group-open:rotate-180" />
        </summary>
        <div className="px-4 pb-4">{content}</div>
      </details>

      <aside
        aria-label="Giới thiệu nhóm"
        className="hidden min-w-0 space-y-3 rounded-2xl border border-border bg-card p-5 text-card-foreground lg:col-start-2 lg:row-start-1 lg:block"
      >
        <h2 className="font-semibold">Giới thiệu nhóm</h2>
        {content}
      </aside>
    </>
  );
}
