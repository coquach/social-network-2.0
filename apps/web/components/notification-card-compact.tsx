'use client';

import React from 'react';
import Link from 'next/link';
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

interface NotificationCardCompactProps {
  notif: NotificationDTO;
  onClick?: (id: string) => void;
  onOpenModeration?: (notif: NotificationDTO) => void;
  onOpenWellness?: (notif: NotificationDTO) => void;
}

/**
 * NotificationCardCompact - Compact notification item for the Navbar Dropdown.
 */
export const NotificationCardCompact = ({
  notif,
  onClick,
  onOpenModeration,
  onOpenWellness,
}: NotificationCardCompactProps) => {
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
    <Link
      href={href}
      onClick={handleClick}
      className={cn(
        'flex items-start gap-3 p-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.08] w-full min-w-0 overflow-hidden',
        display.isCrisis
          ? 'bg-rose-50/50 dark:bg-rose-500/10'
          : display.isUnread
            ? 'bg-sky-50/40 dark:bg-sky-500/10'
            : 'bg-white dark:bg-slate-950',
      )}
    >
      <NotificationAvatar display={display} alt={display.displayTitle} />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 leading-snug truncate">
            {display.displayTitle}
          </p>
          {display.isCrisis && (
            <span className="shrink-0 rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-rose-700">
              Khẩn cấp
            </span>
          )}
        </div>
        {display.displayMessage && (
          <NotificationMessage
            message={display.displayMessage}
            metadata={display.metadata}
            className="line-clamp-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-0.5 break-words"
          />
        )}
        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
          {display.relativeTime}
        </p>
      </div>

      {display.isUnread && (
        <span
          aria-label="Chưa đọc"
          className="w-2 h-2 rounded-full bg-sky-500 shrink-0 mt-1.5"
        />
      )}
    </Link>
  );
};

NotificationCardCompact.Skeleton = function NotificationCardCompactSkeleton() {
  return (
    <div className="flex items-start gap-3 p-3.5 animate-pulse">
      <div className="w-10 h-10 rounded-xl bg-slate-200/80 shrink-0" />
      <div className="flex flex-col flex-1 gap-1.5">
        <div className="h-3.5 w-2/3 bg-slate-200/80 rounded" />
        <div className="h-3 w-full bg-slate-100 rounded" />
        <div className="h-2.5 w-1/3 bg-slate-100 rounded mt-0.5" />
      </div>
    </div>
  );
};
