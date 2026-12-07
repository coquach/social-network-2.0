'use client';

import { ChevronRight, Clock3 } from 'lucide-react';
import Image from 'next/image';
import type { ContentModerationDTO } from '@repo/shared';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  formatDateTime,
  getActionLabel,
  getActionToneClassName,
  getDecisionLabel,
  getDecisionToneClassName,
  getReasonLabel,
  getTargetLabel,
} from './moderation-history-utils';

const actionBorders: Record<string, string> = {
  ALLOW: 'border-l-emerald-400',
  ALLOW_WITH_WARNING: 'border-l-amber-400',
  ALLOW_WITH_SUPPORT: 'border-l-violet-400',
  HARD_BLOCK: 'border-l-rose-500',
};

export function ModerationHistoryItem({
  item,
  onOpenDetail,
}: {
  item: ContentModerationDTO;
  onOpenDetail: (appeal: boolean) => void;
}) {
  const action = item.action?.toUpperCase();
  const decision = item.finalDecision?.toUpperCase();
  const canAppeal = action === 'HARD_BLOCK' || action === 'ALLOW_WITH_WARNING';
  const reason = getReasonLabel(item).trim();
  const compliant = action === 'ALLOW' && (!reason || ['no_violation', 'không có mô tả lý do'].includes(reason.toLowerCase()));
  const targetPreview = item.targetPreview;
  const image = targetPreview?.imageUrl as string | { url?: string } | undefined;
  const previewImageUrl = typeof image === 'string' ? image : image?.url;

  return (
    <article className={cn(
      'space-y-2.5 rounded-xl border border-slate-200 border-l-4 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950 sm:p-4',
      actionBorders[action ?? ''] ?? 'border-l-slate-300',
    )}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{getTargetLabel(item.targetType)}</Badge>
          <Badge className={getActionToneClassName(action)}>{getActionLabel(action)}</Badge>
          {decision ? <Badge className={getDecisionToneClassName(decision)}>{getDecisionLabel(decision)}</Badge> : null}
        </div>
        <span className="flex items-center gap-1.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
          <Clock3 className="size-3.5" aria-hidden="true" />
          {formatDateTime(item.createdAt)}
        </span>
      </div>

      <p className={cn('line-clamp-3 text-sm leading-relaxed wrap-break-word', compliant ? 'text-slate-500 dark:text-slate-400' : 'text-slate-700 dark:text-slate-300')}>
        {compliant ? 'Nội dung tuân thủ tiêu chuẩn cộng đồng' : reason}
      </p>

      {targetPreview?.content || previewImageUrl ? (
        <div className="flex items-start gap-3 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-900">
          {previewImageUrl ? (
            <Image src={previewImageUrl} alt="Ảnh nội dung gốc" width={40} height={40} className="size-10 shrink-0 rounded-md object-cover" />
          ) : null}
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Nội dung gốc</p>
            <p className="line-clamp-3 text-sm whitespace-pre-line wrap-break-word text-slate-700 dark:text-slate-300">
              {targetPreview?.content || 'Hình ảnh'}
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" className="text-sky-700 dark:text-sky-300" onClick={() => onOpenDetail(false)}>
          Xem chi tiết <ChevronRight className="size-4" />
        </Button>
        {canAppeal ? (
          <Button size="sm" className="bg-sky-700 text-white hover:bg-sky-800" onClick={() => onOpenDetail(true)}>
            Kháng cáo
          </Button>
        ) : null}
      </div>
    </article>
  );
}
