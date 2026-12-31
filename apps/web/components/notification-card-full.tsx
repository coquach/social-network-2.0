'use client';

import React from 'react';
import Link from 'next/link';
import { Check, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  NotificationDTO,
  extractProactiveCheckinContext,
  getNotificationRoute,
  useAssistantStore,
} from '@repo/shared';
import { resolveNotificationDisplay } from '@/lib/notification-display';
import { NotificationAvatar } from '@/components/notification-avatar';
import { NotificationMessage } from '@/components/notification-message';

interface NotificationCardFullProps {
  notif: NotificationDTO;
  onClick?: (id: string) => void;
  onMarkRead?: (id: string) => void;
  onDelete?: (id: string) => void;
  onOpenModeration?: (notif: NotificationDTO) => void;
  onOpenWellness?: (notif: NotificationDTO) => void;
}

/**
 * NotificationCardFull - Full notification row for /notifications page.
 * Displays complete untruncated content, aligned header timestamp, and hover quick actions.
 */
export const NotificationCardFull = ({
  notif,
  onClick,
  onMarkRead,
  onDelete,
  onOpenModeration,
  onOpenWellness,
}: NotificationCardFullProps) => {
  const display = resolveNotificationDisplay(notif);
  const href = getNotificationRoute(notif, 'web');
  const openWithProactiveContext = useAssistantStore(
    (s) => s.openWithProactiveContext,
  );

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(notif._id);

    if (display.isContentBlocked) {
      e.preventDefault();
      onOpenModeration?.(notif);
      return;
    }

    if (display.isProactiveIntervention && onOpenWellness) {
      e.preventDefault();
      onOpenWellness(notif);
      return;
    }

    const proactiveCtx = extractProactiveCheckinContext(notif);
    if (proactiveCtx) {
      e.preventDefault();
      openWithProactiveContext(proactiveCtx);
    }
  };

  return (
    <div
      className={cn(
        'group relative transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.08]',
        display.isCrisis
          ? 'bg-rose-50/50 dark:bg-rose-500/10'
          : display.isUnread
            ? 'bg-sky-50/40 dark:bg-sky-500/10'
            : 'bg-white dark:bg-card',
      )}
    >
      <Link
        href={href}
        onClick={handleClick}
        className="flex items-start gap-3.5 p-4 sm:px-5 sm:py-4 w-full"
      >
        <NotificationAvatar display={display} alt={display.displayTitle} />

        <div className="flex-1 min-w-0">
          {/* Title + Timestamp row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate dark:text-foreground">
                {display.displayTitle}
              </p>
              {display.isCrisis && (
                <span className="shrink-0 rounded-full border border-rose-200 bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-700">
                  Khẩn cấp
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-slate-400 whitespace-nowrap">
                {display.relativeTime}
              </span>
              {display.isUnread && (
                <span
                  aria-label="Chưa đọc"
                  className="w-2 h-2 rounded-full bg-sky-500 shrink-0"
                />
              )}
            </div>
          </div>

          {/* Full untruncated message */}
          {display.displayMessage && (
            <NotificationMessage
              message={display.displayMessage}
              metadata={display.metadata}
              className="text-sm text-slate-600 leading-relaxed mt-1 whitespace-normal break-words dark:text-muted-foreground"
            />
          )}
        </div>

        {/* Quick actions on hover */}
        {(onMarkRead || onDelete) && (
          <div
            className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity self-center ml-1"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {display.isUnread && onMarkRead && (
              <button
                type="button"
                title="Đánh dấu đã đọc"
                aria-label="Đánh dấu đã đọc"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onMarkRead(notif._id);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-500/15 transition-colors cursor-pointer"
              >
                <Check size={15} />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                title="Xóa thông báo"
                aria-label="Xóa thông báo"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onDelete(notif._id);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        )}
      </Link>
    </div>
  );
};

NotificationCardFull.Skeleton = function NotificationCardFullSkeleton() {
  return (
    <div className="flex items-start gap-3.5 p-4 sm:px-5 animate-pulse bg-white dark:bg-card">
      <div className="w-10 h-10 rounded-xl bg-slate-200/80 shrink-0 dark:bg-slate-700" />
      <div className="flex flex-col flex-1 gap-2">
        <div className="flex items-center justify-between gap-4">
          <div className="h-4 w-44 bg-slate-200/80 rounded dark:bg-slate-700" />
          <div className="h-3 w-20 bg-slate-100 rounded dark:bg-muted" />
        </div>
        <div className="h-3.5 w-full bg-slate-100 rounded dark:bg-muted" />
        <div className="h-3.5 w-3/4 bg-slate-100 rounded dark:bg-muted" />
      </div>
    </div>
  );
};
