'use client';

import { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import {
  NotificationDTO,
  useDeleteNotification,
  useMarkAllNotificationsAsRead,
  useMarkNotificationAsRead,
  useNotifications,
  useUnreadCount,
} from '@repo/shared';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { AsyncList } from '@/components/ui/async-list';
import { QueryErrorBoundary } from '@/components/query-error-boundary';
import { NotificationCardFull } from '@/components/notification-card-full';
import { NotificationModerationDialog } from '@/components/notification-moderation-dialog';
import { NotificationWellnessDialog } from '@/components/notification-wellness-dialog';
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll';

type NotificationFilterKey =
  | 'all'
  | 'unread'
  | 'moderation'
  | 'wellness'
  | 'interaction';

interface FilterTab {
  key: NotificationFilterKey;
  label: string;
  params: { isRead?: boolean; category?: string };
}

const FILTER_TABS: FilterTab[] = [
  { key: 'all', label: 'Tất cả', params: {} },
  { key: 'unread', label: 'Chưa đọc', params: { isRead: false } },
  { key: 'moderation', label: 'Kiểm duyệt', params: { category: 'MODERATION' } },
  { key: 'wellness', label: 'Hỗ trợ & Sức khỏe', params: { category: 'WELLNESS' } },
  { key: 'interaction', label: 'Tương tác', params: { category: 'INTERACTION' } },
];

export default function NotificationsPage() {
  const [activeFilter, setActiveFilter] = useState<NotificationFilterKey>('all');
  const [moderationNotif, setModerationNotif] =
    useState<NotificationDTO | null>(null);
  const [wellnessNotif, setWellnessNotif] =
    useState<NotificationDTO | null>(null);

  const currentTab =
    FILTER_TABS.find((t) => t.key === activeFilter) ?? FILTER_TABS[0];

  const {
    data,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useNotifications(currentTab.params);

  const notifications = data?.pages.flatMap((p) => p.data) ?? [];
  const { data: unreadCount } = useUnreadCount();
  const { mutate: markRead } = useMarkNotificationAsRead();
  const { mutate: markReadAll, isPending: isMarkingAll } =
    useMarkAllNotificationsAsRead();
  const { mutate: deleteNotif } = useDeleteNotification();

  const { sentinelRef } = useInfiniteScroll({
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  });

  const unread = unreadCount ?? 0;

  return (
    <QueryErrorBoundary>
      <div className="max-w-3xl mx-auto py-6 px-4 space-y-5">
        {/* ── Header & Filter Tabs ── */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900 dark:text-foreground">Thông báo</h1>
              {unread > 0 && (
                <span className="px-2.5 py-0.5 text-xs rounded-full bg-sky-100 text-sky-700 font-semibold">
                  {unread} chưa đọc
                </span>
              )}
            </div>

            <Button
              size="sm"
              variant="ghost"
              className="gap-1.5 text-xs font-medium text-sky-600 hover:text-sky-700 hover:bg-sky-50 rounded-xl"
              onClick={() => markReadAll()}
              disabled={unread === 0 || isMarkingAll}
            >
              <CheckCheck size={15} />
              Đánh dấu tất cả đã đọc
            </Button>
          </div>

          {/* Filter Pills */}
          <div
            role="tablist"
            aria-label="Bộ lọc thông báo"
            className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
          >
            {FILTER_TABS.map((tab) => {
              const isActive = tab.key === activeFilter;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveFilter(tab.key)}
                  className={cn(
                    'px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer',
                    isActive
                      ? 'bg-sky-500 text-white shadow-sm'
                      : 'bg-white text-slate-600 border border-slate-200/80 hover:bg-slate-100/80 hover:text-slate-900 dark:bg-card dark:border-border dark:text-muted-foreground dark:hover:bg-slate-700 dark:hover:text-foreground',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Unified Notification List ── */}
        <AsyncList
          items={notifications}
          keyExtractor={(notif) => notif._id}
          isLoading={isLoading}
          isError={isError}
          errorMessage={error?.message}
          skeletonCount={6}
          className="space-y-0 bg-white rounded-2xl border border-slate-200/70 shadow-sm divide-y divide-slate-100 overflow-hidden dark:bg-card dark:border-border dark:divide-border"
          skeleton={<NotificationCardFull.Skeleton />}
          emptyState={
            <div className="bg-white rounded-2xl border border-slate-200/70 shadow-sm flex flex-col items-center justify-center gap-3.5 py-20 px-4 text-center dark:bg-card dark:border-border">
              <div className="flex items-center justify-center w-14 h-14 rounded-full bg-sky-50">
                <Bell size={26} className="text-sky-400" />
              </div>
              <div>
                <p className="font-semibold text-slate-800 dark:text-foreground">
                  {activeFilter === 'all'
                    ? 'Chưa có thông báo nào'
                    : `Không có thông báo trong mục "${currentTab.label}"`}
                </p>
                <p className="text-sm text-slate-500 mt-1 dark:text-muted-foreground">
                  Các hoạt động mới, tương tác và cập nhật từ Sentimeta sẽ xuất hiện ở đây.
                </p>
              </div>
            </div>
          }
          renderItem={(notif) => (
            <NotificationCardFull
              notif={notif}
              onClick={(id) => markRead(id)}
              onMarkRead={(id) => markRead(id)}
              onDelete={(id) => deleteNotif(id)}
              onOpenModeration={(item) => setModerationNotif(item)}
              onOpenWellness={(item) => setWellnessNotif(item)}
            />
          )}
          sentinelRef={sentinelRef}
          isFetchingNextPage={isFetchingNextPage}
          loadingMore={
            <div className="divide-y divide-slate-100 border-t border-slate-100 dark:border-border dark:divide-border">
              {Array.from({ length: 2 }).map((_, i) => (
                <NotificationCardFull.Skeleton key={i} />
              ))}
            </div>
          }
          stagger
        />
      </div>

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
    </QueryErrorBoundary>
  );
}
