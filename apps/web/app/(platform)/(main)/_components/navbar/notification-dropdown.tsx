'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import {
  NotificationDTO,
  useMarkAllNotificationsAsRead,
  useMarkNotificationAsRead,
  useNotifications,
  useUnreadCount,
} from '@repo/shared';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NotificationCardCompact } from '@/components/notification-card-compact';
import { NotificationModerationDialog } from '@/components/notification-moderation-dialog';
import { NotificationWellnessDialog } from '@/components/notification-wellness-dialog';

export const NotificationDropdown = () => {
  const [open, setOpen] = useState(false);
  const [moderationNotif, setModerationNotif] =
    useState<NotificationDTO | null>(null);
  const [wellnessNotif, setWellnessNotif] =
    useState<NotificationDTO | null>(null);

  const { data, isLoading } = useNotifications({}, { enabled: open });
  const notifications = data?.pages.flatMap((p) => p.data) ?? [];
  const { data: unreadCount } = useUnreadCount();
  const { mutate: markRead } = useMarkNotificationAsRead();
  const { mutate: markReadAll, isPending: isMarkingAll } =
    useMarkAllNotificationsAsRead();

  const unread = unreadCount ?? 0;

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Thông báo"
            className="relative h-full flex items-center justify-center p-2 hover:bg-sky-500/10 rounded-md cursor-pointer transition-colors"
          >
            <Bell size={22} className="text-sky-500" />
            {unread > 0 && (
              <span className="absolute -top-0.5 -right-0.5 bg-rose-500 text-white rounded-full text-[10px] font-semibold min-w-4 h-4 px-1 flex items-center justify-center ring-2 ring-white">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          className="w-[380px] max-w-[calc(100vw-2rem)] rounded-2xl shadow-xl shadow-slate-200/60 border border-slate-100 bg-white p-0 overflow-hidden dark:shadow-none dark:border-slate-800 dark:bg-slate-950"
          align="end"
          sideOffset={8}
        >
          {/* Sticky Header */}
          <div className="sticky top-0 z-10 flex items-center justify-between px-4 py-3 bg-white/95 backdrop-blur-xs border-b border-slate-100 dark:bg-slate-950/95 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Thông báo
              </span>
              {unread > 0 && (
                <span className="px-2 py-0.5 text-[11px] rounded-full bg-sky-100 text-sky-700 font-semibold dark:bg-sky-500/20 dark:text-sky-300">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => markReadAll()}
              disabled={unread === 0 || isMarkingAll}
              className="text-xs font-medium text-sky-600 hover:text-sky-700 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors cursor-pointer dark:text-sky-400 dark:hover:text-sky-300 dark:disabled:text-slate-600"
            >
              Đánh dấu đã đọc tất cả
            </button>
          </div>

          {/* Notification List */}
          <div className="max-h-[420px] overflow-y-auto overflow-x-hidden divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <NotificationCardCompact.Skeleton key={i} />
              ))
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
                <div className="w-11 h-11 rounded-full bg-sky-50 flex items-center justify-center mb-2.5 dark:bg-sky-950/60">
                  <Bell size={20} className="text-sky-400" />
                </div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Chưa có thông báo
                </p>
                <p className="text-xs text-slate-400 mt-0.5 dark:text-slate-500">
                  Các cập nhật mới sẽ hiển thị tại đây.
                </p>
              </div>
            ) : (
              notifications.slice(0, 6).map((notif) => (
                <DropdownMenuItem
                  key={notif._id}
                  asChild
                  className="p-0 rounded-none focus:bg-transparent"
                >
                  <NotificationCardCompact
                    notif={notif}
                    onClick={(id) => {
                      markRead(id);
                      setOpen(false);
                    }}
                    onOpenModeration={(item) => {
                      setOpen(false);
                      setModerationNotif(item);
                    }}
                    onOpenWellness={(item) => {
                      setOpen(false);
                      setWellnessNotif(item);
                    }}
                  />
                </DropdownMenuItem>
              ))
            )}
          </div>

          {/* Sticky Footer */}
          <div className="sticky bottom-0 z-10 border-t border-slate-100 bg-slate-50/50">
            <DropdownMenuItem asChild className="p-0 rounded-none focus:bg-transparent">
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="w-full flex items-center justify-center bg-slate-50/50 hover:bg-sky-50 text-sky-600 font-medium text-xs py-3 transition-colors cursor-pointer"
              >
                Xem tất cả thông báo
              </Link>
            </DropdownMenuItem>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <NotificationModerationDialog
        notif={moderationNotif}
        open={Boolean(moderationNotif)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setModerationNotif(null);
        }}
      />

      <NotificationWellnessDialog
        notif={wellnessNotif}
        open={Boolean(wellnessNotif)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setWellnessNotif(null);
        }}
      />
    </>
  );
};
