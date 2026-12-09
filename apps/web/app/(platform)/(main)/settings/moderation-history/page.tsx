'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, RefreshCcw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { moderationService, TargetType, useUserModerationHistory, type PostModerationAction } from '@repo/shared';

import { ErrorFallback } from '@/components/error-fallback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { AccountTrustCard } from './_components/account-trust-card';
import { ModerationDetailSheet } from './_components/moderation-history-detail-sheet';
import { EmptyModerationState } from './_components/moderation-history-empty-state';
import { ModerationHistoryItem } from './_components/moderation-history-item';
import { ModerationHistoryPagination } from './_components/moderation-history-pagination';
import { ModerationSkeletonList } from './_components/moderation-history-skeleton-list';
import { getActionLabel, getTargetLabel } from './_components/moderation-history-utils';

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
const TARGET_TYPE_OPTIONS = [TargetType.POST, TargetType.COMMENT, TargetType.SHARE] as const;
const ACTION_OPTIONS: PostModerationAction[] = ['ALLOW', 'ALLOW_WITH_WARNING', 'ALLOW_WITH_SUPPORT', 'HARD_BLOCK'];
const triggerClass = 'h-10 w-full rounded-xl border-slate-200 bg-slate-50 shadow-none dark:border-slate-700 dark:bg-slate-900';

export default function SettingsModerationHistoryPage() {
  const router = useRouter();
  const { userId } = useAuth();
  const listHeading = useRef<HTMLHeadingElement>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [targetType, setTargetType] = useState<TargetType | 'all'>('all');
  const [action, setAction] = useState<PostModerationAction | 'all'>('all');
  const [detail, setDetail] = useState<{ id: string; appeal: boolean } | null>(null);

  const moderationQuery = useUserModerationHistory({
    page,
    limit: pageSize,
    targetType: targetType === 'all' ? undefined : targetType,
    action: action === 'all' ? undefined : action,
  });
  const trustQuery = useQuery({
    queryKey: ['my-moderation-trust-stats', userId],
    queryFn: moderationService.getMyTrustStats,
    enabled: Boolean(userId),
    staleTime: 30_000,
  });

  const loadingList = moderationQuery.isLoading || moderationQuery.isPlaceholderData;
  const refreshing = moderationQuery.isFetching || trustQuery.isFetching;
  const rows = moderationQuery.data?.data ?? [];
  const total = moderationQuery.data?.total ?? 0;
  const lastPage = Math.max(1, moderationQuery.data?.totalPages ?? 1);
  const hasFilters = targetType !== 'all' || action !== 'all' || pageSize !== 10;
  const targetLabel = targetType === 'all' ? 'Mọi loại nội dung' : getTargetLabel(targetType);
  const actionLabel = action === 'all' ? 'Mọi trạng thái' : getActionLabel(action);

  useEffect(() => {
    if (!loadingList && !moderationQuery.isError && page > lastPage) setPage(lastPage);
  }, [lastPage, loadingList, moderationQuery.isError, page]);

  function resetFilters() {
    setTargetType('all');
    setAction('all');
    setPageSize(10);
    setPage(1);
  }

  function showBlocked() {
    setAction('HARD_BLOCK');
    setPage(1);
    listHeading.current?.focus({ preventScroll: true });
    listHeading.current?.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }

  return (
    <div className="min-h-full bg-slate-50 dark:bg-slate-950">
      <div className="mx-auto max-w-5xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2">
            <Button variant="ghost" size="icon" onClick={() => router.back()} className="shrink-0 md:hidden" aria-label="Quay lại">
              <ChevronLeft className="size-5" />
            </Button>
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold tracking-tight text-sky-700 dark:text-sky-300">
                Lịch sử kiểm duyệt
              </h1>
              <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">
                Theo dõi điểm uy tín tài khoản và lịch sử kiểm duyệt các nội dung bạn đã đăng tải trên Sentimeta.
              </p>
            </div>
          </div>
          <Button variant="outline" disabled={refreshing || !userId} className="self-start rounded-xl" onClick={() => {
            void Promise.all([moderationQuery.refetch(), trustQuery.refetch()]);
          }}>
            <RefreshCcw className={cn('size-4', refreshing && 'animate-spin')} />
            Làm mới
          </Button>
        </header>

        <AccountTrustCard stats={trustQuery.data} loading={trustQuery.isLoading} onShowBlocked={showBlocked} />

        <section aria-labelledby="history-filters-heading" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="history-filters-heading" className="text-base font-semibold">Bộ lọc</h2>
            {hasFilters ? (
              <Button variant="ghost" size="sm" className="text-sky-700 dark:text-sky-300" onClick={resetFilters}>
                Đặt lại bộ lọc
              </Button>
            ) : null}
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="min-w-0 space-y-2">
              <label htmlFor="moderation-target" className="text-sm font-medium">Loại nội dung</label>
              <Select value={targetType} onValueChange={(value: TargetType | 'all') => {
                setTargetType(value);
                setPage(1);
              }}>
                <SelectTrigger id="moderation-target" className={triggerClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  {TARGET_TYPE_OPTIONS.map((value) => (
                    <SelectItem key={value} value={value}>{getTargetLabel(value)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-2">
              <label htmlFor="moderation-action" className="text-sm font-medium">Trạng thái xử lý</label>
              <Select value={action} onValueChange={(value: PostModerationAction | 'all') => {
                setAction(value);
                setPage(1);
              }}>
                <SelectTrigger id="moderation-action" className={triggerClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả</SelectItem>
                  {ACTION_OPTIONS.map((value) => (
                    <SelectItem key={value} value={value}>{getActionLabel(value)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="min-w-0 space-y-2">
              <label htmlFor="moderation-limit" className="text-sm font-medium">Số bản ghi mỗi trang</label>
              <Select value={String(pageSize)} onValueChange={(value) => {
                setPageSize(Number(value));
                setPage(1);
              }}>
                <SelectTrigger id="moderation-limit" className={triggerClass}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAGE_SIZE_OPTIONS.map((value) => (
                    <SelectItem key={value} value={String(value)}>{value}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        <Card className="gap-0 overflow-hidden rounded-2xl border-slate-200 bg-white py-0 shadow-sm dark:border-slate-800 dark:bg-slate-950">
          <CardHeader className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 px-4 py-4 dark:border-slate-800 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>
                <h2 ref={listHeading} tabIndex={-1} className="scroll-mt-16 text-base font-semibold focus:outline-none">
                  Danh sách bản ghi
                </h2>
              </CardTitle>
              {!loadingList && !moderationQuery.isError ? (
                <Badge className="bg-cyan-50 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300">{total} bản ghi</Badge>
              ) : null}
            </div>
            <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
              Chế độ xem hiện tại <span className="ml-1 font-medium text-slate-700 dark:text-slate-200">{targetLabel} · {actionLabel}</span>
            </p>
          </CardHeader>
          <CardContent className="space-y-2.5 p-4 sm:p-5" aria-busy={loadingList}>
            {moderationQuery.isError ? (
              <ErrorFallback message="Không thể tải lịch sử kiểm duyệt." />
            ) : loadingList ? (
              <ModerationSkeletonList />
            ) : rows.length === 0 ? (
              <EmptyModerationState />
            ) : (
              rows.map((item) => (
                <ModerationHistoryItem
                  key={item.id}
                  item={item}
                  onOpenDetail={(appeal) => setDetail({ id: item.id, appeal })}
                />
              ))
            )}
          </CardContent>
          {!loadingList && !moderationQuery.isError && total > pageSize ? (
            <CardFooter className="border-t border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-5">
              <ModerationHistoryPagination page={page} pageSize={pageSize} total={total} onPageChange={setPage} />
            </CardFooter>
          ) : null}
        </Card>

        <ModerationDetailSheet
          moderationId={detail?.id ?? null}
          open={detail !== null}
          focusAppeal={detail?.appeal}
          onOpenChange={(open) => { if (!open) setDetail(null); }}
        />
      </div>
    </div>
  );
}
