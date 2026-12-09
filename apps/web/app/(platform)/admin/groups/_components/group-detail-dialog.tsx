'use client';

import { useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Trash2, Unlock } from 'lucide-react';
import Image from 'next/image';
import { toast } from 'sonner';
import { type AdminGroupDTO, GroupPrivacy, GroupStatus, groupService } from '@repo/shared';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useGroupModeration, useGroupReports } from '@/hooks/admin/use-admin-group';
import { getRoleFromClaims } from '@/lib/role';
import { formatDateVN } from '@/utils/user.utils';
import { AdminDetailDrawer, CopyId, DetailAvatar, DetailStat } from '../../_components/admin-detail-drawer';
import { ConfirmActionDialog } from '../../_components/confirm-action-dialog';
import { DetailReports } from '../../_components/detail-reports';

const statusDisplay = {
  [GroupStatus.ACTIVE]: { label: 'Hoạt động', color: 'bg-emerald-50 text-emerald-700' },
  [GroupStatus.INACTIVE]: { label: 'Tạm dừng', color: 'bg-amber-50 text-amber-800' },
  [GroupStatus.BANNED]: { label: 'Tạm khóa', color: 'bg-rose-50 text-rose-700' },
  [GroupStatus.DELETED]: { label: 'Đã xóa', color: 'bg-slate-100 text-slate-700' },
};

export function GroupDetailDrawer({
  group,
  open,
  onOpenChange,
}: {
  group: AdminGroupDTO;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { sessionClaims } = useAuth();
  const canDelete = getRoleFromClaims(sessionClaims) === 'admin';
  const queryClient = useQueryClient();
  const { banMutation, unbanMutation } = useGroupModeration();
  const [updatedStatus, setUpdatedStatus] = useState<GroupStatus>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reportsResolved, setReportsResolved] = useState(false);
  const status = updatedStatus ?? group.status ?? GroupStatus.ACTIVE;
  const statusMeta = statusDisplay[status];

  const detail = useQuery({
    queryKey: ['admin-group-detail', group.id],
    queryFn: () => groupService.getGroupById(group.id),
    enabled: open,
    staleTime: 30_000,
    retry: false,
  });
  const reportQuery = useGroupReports(open ? group.id : undefined, { limit: 5 });
  const reports = open ? reportQuery.data?.pages.flatMap((page) => page.data) ?? [] : [];
  const cover = detail.data?.coverImageUrl;

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const deleted = await groupService.deleteGroup(group.id);
      if (!deleted) throw new Error('Không thể xóa nhóm.');
    },
    onSuccess: () => {
      setUpdatedStatus(GroupStatus.DELETED);
      void queryClient.invalidateQueries({ queryKey: ['admin-groups'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-group-detail', group.id] });
      toast.success('Đã xóa nhóm');
    },
    onError: () => toast.error('Không thể xóa nhóm.'),
  });
  const busy = banMutation.isPending || unbanMutation.isPending || deleteMutation.isPending;
  const pendingCount = reportsResolved ? 0 : group.reports;

  return (
    <AdminDetailDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Chi tiết nhóm"
      header={
        <div>
          {cover ? (
            <div className="relative mb-3 h-20 overflow-hidden rounded-lg bg-slate-100 sm:h-24">
              <Image src={cover} alt="" fill unoptimized sizes="(max-width: 640px) 100vw, 540px" className="object-cover" />
            </div>
          ) : null}
          <div className="flex items-start gap-3">
            <DetailAvatar name={group.name} src={detail.data?.avatarUrl || group.avatarUrl} className="size-16 rounded-xl text-lg" />
            <div className="min-w-0 space-y-2">
              <p className="text-xl font-semibold [overflow-wrap:anywhere] text-slate-900">{group.name}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge className={statusMeta.color}>{statusMeta.label}</Badge>
                <Badge className="bg-sky-50 text-sky-700">
                  {group.privacy === GroupPrivacy.PUBLIC ? 'Công khai' : 'Riêng tư'}
                </Badge>
                <CopyId id={group.id} label="ID nhóm" />
              </div>
            </div>
          </div>
        </div>
      }
      footer={status !== GroupStatus.DELETED ? (
        <>
          {canDelete ? (
            <Button variant="outline" disabled={busy} className="text-rose-700" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-4" />
              {deleteMutation.isPending ? 'Đang xóa…' : 'Xóa nhóm'}
            </Button>
          ) : null}
          {status === GroupStatus.BANNED ? (
            <Button variant="outline" disabled={busy} onClick={() => {
              unbanMutation.mutate(group.id, { onSuccess: () => setUpdatedStatus(GroupStatus.ACTIVE) });
            }}>
              <Unlock className="size-4" />
              {unbanMutation.isPending ? 'Đang mở khóa…' : 'Mở khóa nhóm'}
            </Button>
          ) : (
            <Button variant="destructive" disabled={busy} onClick={() => {
              banMutation.mutate(group.id, { onSuccess: () => {
                setUpdatedStatus(GroupStatus.BANNED);
                setReportsResolved(true);
              } });
            }}>
              <Lock className="size-4" />
              {banMutation.isPending ? 'Đang tạm khóa…' : 'Tạm khóa nhóm'}
            </Button>
          )}
        </>
      ) : null}
    >
      <section className="space-y-2 rounded-xl border border-slate-200 p-4">
        <h3 className="text-sm font-semibold">Mô tả nhóm</h3>
        <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere] text-slate-600">
          {detail.isLoading ? 'Đang tải mô tả…' : detail.isError ? 'Không thể tải mô tả.' : detail.data?.description?.trim() || 'Chưa có mô tả'}
        </p>
        {detail.isError ? (
          <Button variant="outline" size="sm" onClick={() => { void detail.refetch(); }}>Thử lại</Button>
        ) : null}
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Thông tin &amp; thống kê</h3>
        <dl className="grid grid-cols-2 gap-2">
          <DetailStat label="Chủ nhóm">
            {group.owner ? (
              <div className="flex flex-wrap items-start gap-2">
                <DetailAvatar name={group.owner.fullName} src={group.owner.avatarUrl} className="size-8" />
                <div className="min-w-0 space-y-1">
                  <p className="[overflow-wrap:anywhere]">{group.owner.fullName}</p>
                  <CopyId id={group.owner.id} label="ID chủ nhóm" />
                </div>
              </div>
            ) : 'Chưa có thông tin'}
          </DetailStat>
          <DetailStat label="Thành viên">{group.members.toLocaleString('vi-VN')}</DetailStat>
          <DetailStat label="Ngày tạo">{formatDateVN(group.createdAt)}</DetailStat>
          <DetailStat
            label="Báo cáo đang chờ"
            className={pendingCount > 0 ? 'border-amber-200 bg-amber-50 text-amber-900' : undefined}
          >
            {pendingCount.toLocaleString('vi-VN')}
          </DetailStat>
        </dl>
      </section>
      <DetailReports
        reports={reports}
        loading={reportQuery.isLoading}
        failed={reportQuery.isError}
        hasMore={reportQuery.hasNextPage}
        loadingMore={reportQuery.isFetchingNextPage}
        onLoadMore={() => { void reportQuery.fetchNextPage(); }}
        onRetry={() => { void reportQuery.refetch(); }}
      />
      <ConfirmActionDialog
        open={open && confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Xóa nhóm “${group.name}”?`}
        description="Nhóm sẽ bị xóa khỏi hệ thống. Hành động này ảnh hưởng đến toàn bộ thành viên."
        confirmText="Xóa nhóm"
        confirmVariant="destructive"
        onConfirm={() => { if (canDelete && !busy) deleteMutation.mutate(); }}
      />
    </AdminDetailDrawer>
  );
}
