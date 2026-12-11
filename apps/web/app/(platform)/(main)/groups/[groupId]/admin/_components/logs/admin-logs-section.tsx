'use client';

import { useEffect, useMemo, useState } from 'react';
import { useInView } from 'react-intersection-observer';

import { useGroupPermissionContext } from '@/contexts/group-permission-context';
import { useGroupLogs } from '@repo/shared';

import { GroupRole } from '@repo/shared/types/enums';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { GroupEventLog } from "@repo/shared";
import { GroupPermission } from '@repo/shared/types/enums';
import { LogRow } from './log-row';

// ===== single source of truth =====
type EventMeta = {
  label: string; // label hiển thị trong dropdown
  badgeLabel: string; // label hiển thị trên badge
  className: string; // style badge
};

export const EVENTS: Record<GroupEventLog, EventMeta> = {
  [GroupEventLog.GROUP_UPDATED]: {
    label: 'Cập nhật nhóm',
    badgeLabel: 'Cập nhật',
    className: 'not-dark:bg-sky-50 text-sky-700 not-dark:border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30',
  },
  [GroupEventLog.GROUP_SETTING_CHANGED]: {
    label: 'Thay đổi cài đặt nhóm',
    badgeLabel: 'Cài đặt',
    className: 'not-dark:bg-sky-50 text-sky-700 not-dark:border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30',
  },
  [GroupEventLog.JOIN_REQUEST_APPROVED]: {
    label: 'Duyệt yêu cầu tham gia',
    badgeLabel: 'Duyệt YC',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30',
  },
  [GroupEventLog.JOIN_REQUEST_REJECTED]: {
    label: 'Từ chối yêu cầu tham gia',
    badgeLabel: 'Từ chối YC',
    className: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/30',
  },
  [GroupEventLog.MEMBER_JOINED]: {
    label: 'Thành viên đã tham gia',
    badgeLabel: 'Tham gia',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/30',
  },
  [GroupEventLog.MEMBER_LEFT]: {
    label: 'Thành viên đã rời nhóm',
    badgeLabel: 'Rời nhóm',
    className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30',
  },
  [GroupEventLog.MEMBER_REMOVED]: {
    label: 'Thành viên bị xóa khỏi nhóm',
    badgeLabel: 'Xóa TV',
    className: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/30',
  },
  [GroupEventLog.MEMBER_BANNED]: {
    label: 'Thành viên bị chặn',
    badgeLabel: 'Chặn TV',
    className: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/30',
  },
  [GroupEventLog.MEMBER_UNBANNED]: {
    label: 'Thành viên được bỏ chặn',
    badgeLabel: 'Bỏ chặn',
    className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30',
  },
  [GroupEventLog.POST_APPROVED]: {
    label: 'Bài viết được duyệt',
    badgeLabel: 'Duyệt bài',
    className: 'not-dark:bg-sky-50 text-sky-700 not-dark:border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30',
  },
  [GroupEventLog.POST_REJECTED]: {
    label: 'Bài viết bị từ chối',
    badgeLabel: 'Từ chối bài',
    className: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-400/30',
  },
  [GroupEventLog.MEMBER_ROLE_CHANGED]: {
    label: 'Thay đổi vai trò',
    badgeLabel: 'Vai trò',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30',
  },
  [GroupEventLog.MEMBER_PERMISSION_CHANGED]: {
    label: 'Thay đổi quyền',
    badgeLabel: 'Quyền',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30',
  },
};

// ===== derived exports (if you still want these names) =====
export const EVENT_LABEL: Record<GroupEventLog, string> = Object.fromEntries(
  Object.entries(EVENTS).map(([k, v]) => [k, v.label])
) as Record<GroupEventLog, string>;

export const EVENT_BADGE: Record<
  GroupEventLog,
  { label: string; className: string }
> = Object.fromEntries(
  Object.entries(EVENTS).map(([k, v]) => [
    k,
    { label: v.badgeLabel, className: v.className },
  ])
) as Record<GroupEventLog, { label: string; className: string }>;

type Props = {
  groupId: string;
};

export const GroupAdminLogsSection = ({ groupId }: Props) => {
  const { role, can } = useGroupPermissionContext();
  const EVENT_OPTIONS = useMemo(
    () => [
      { label: 'Tất cả hoạt động', value: 'ALL' as const },
      ...(Object.entries(EVENTS) as [GroupEventLog, EventMeta][]).map(
        ([value, meta]) => ({ value, label: meta.label })
      ),
    ],
    []
  );
  const [eventFilter, setEventFilter] = useState<'ALL' | GroupEventLog>('ALL');

  const isAdminLike =
    role === GroupRole.OWNER ||
    role === GroupRole.ADMIN ||
    role === GroupRole.MODERATOR;

  const canViewLogs =
    !!groupId && (isAdminLike || can(GroupPermission.VIEW_REPORTS));

  const effectiveGroupId = canViewLogs ? groupId : '';

  const filter = useMemo(
    () => ({
      cursor: undefined,
      eventType: eventFilter === 'ALL' ? undefined : eventFilter,
    }),
    [eventFilter]
  );

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
  } = useGroupLogs(effectiveGroupId, filter);

  const logs = data?.pages.flatMap((p) => p.data) ?? [];
  const { ref, inView } = useInView({ threshold: 0 });

  useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [inView, hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (!canViewLogs) {
    return (
      <div className="rounded-xl border border-dashed border-sky-300 not-dark:bg-sky-50 px-4 py-5 text-sm text-sky-800 dark:bg-card dark:border-border dark:text-sky-300">
        Bạn không có quyền xem nhật ký hoạt động trong nhóm này.
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-4 text-sm text-red-700 dark:bg-red-500/10 dark:border-border dark:text-red-300">
        Có lỗi xảy ra khi tải nhật ký hoạt động. Vui lòng thử lại sau.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header + filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 not-dark:bg-sky-50 border not-dark:border-sky-200 shadow-sm rounded-xl px-4 py-3 dark:bg-card dark:border-border">
        <div>
          <h2 className="text-lg font-bold text-sky-700 dark:text-sky-400">Nhật kí hoạt động</h2>
          <p className="text-xs text-sky-600/90 dark:text-slate-400">
            Xem lại các hoạt động quản trị trong nhóm.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-sky-700 font-medium dark:text-sky-400">Lọc</span>
          <Select
            value={eventFilter}
            onValueChange={(v) => setEventFilter(v as 'ALL' | GroupEventLog)}
          >
            <SelectTrigger className="h-9 w-48 border-sky-400 text-sm focus:ring-sky-500 focus:ring-1 dark:border-sky-400/40">
              <SelectValue placeholder="L�?c hoạt �?�?ng" />
            </SelectTrigger>
            <SelectContent>
              {EVENT_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Content */}
      <div className="rounded-xl border not-dark:border-sky-100 not-dark:bg-white/90 dark:bg-card dark:border-border">
        {isLoading && (
          <div className="space-y-3 px-4 py-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="flex items-start gap-3 rounded-lg border not-dark:border-slate-100 not-dark:bg-slate-50/70 px-3 py-3 dark:bg-muted dark:border-border"
              >
                <Skeleton className="h-8 w-8 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-40" />
                  <Skeleton className="h-3 w-64" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && logs.length === 0 && (
          <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-full not-dark:bg-sky-50 dark:bg-sky-500/15">
              <span className="text-lg">??</span>
            </div>
            <p className="text-sm font-medium not-dark:text-slate-800 dark:text-foreground">
              Chưa có hoạt động quản trị nào trong nhóm
            </p>
            <p className="text-xs not-dark:text-slate-500 dark:text-muted-foreground">
              Các hoạt động quản trị như duyệt yêu cầu tham gia, phê duyệt bài
              viết, thay đổi cài đặt nhóm sẽ hiển thị ở đây.
            </p>
          </div>
        )}

        {!isLoading && logs.length > 0 && (
          <div className="divide-y divide-slate-100 px-4 py-3">
            {logs.map((log) => (
              <LogRow key={log.id} log={log} />
            ))}
          </div>
        )}
      </div>

      <div ref={ref} className="h-8 flex items-center justify-center">
        {isFetchingNextPage && (
          <span className="text-xs text-sky-600/80 dark:text-sky-400">
            Đang tải thêm nhật ký hoạt động...
          </span>
        )}
        {!hasNextPage && (
          <span className="text-xs not-dark:text-slate-400 dark:text-muted-foreground">
            Đã tải hết nhật ký hoạt động.
          </span>
        )}
      </div>
    </div>
  );
};
