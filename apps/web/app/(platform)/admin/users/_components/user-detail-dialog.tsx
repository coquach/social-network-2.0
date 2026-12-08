'use client';

import { useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { ArrowRight, Lock, Unlock } from 'lucide-react';
import Link from 'next/link';
import { SystemRole, UserStatus } from '@repo/shared';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  useAdminUserProfile,
  useBanUser,
  useUnbanUser,
  useUpdateProfileRole,
} from '@/hooks/admin/use-admin-users';
import { getRoleFromClaims } from '@/lib/role';
import { cn } from '@/lib/utils';
import type { AdminSystemUserDTO } from '@/models/user/admin-userDTO';
import { formatDateVN, getFullName } from '@/utils/user.utils';
import { AdminDetailDrawer, CopyId, DetailAvatar, DetailStat } from '../../_components/admin-detail-drawer';
import { getTrustStats, TrustBadge } from './trust-stats';

const roleLabels: Record<SystemRole, string> = {
  [SystemRole.ADMIN]: 'Quản trị viên',
  [SystemRole.MODERATOR]: 'Kiểm duyệt viên',
  [SystemRole.USER]: 'Người dùng',
};

const statusDisplay = {
  [UserStatus.ACTIVE]: { label: 'Hoạt động', color: 'bg-emerald-50 text-emerald-700' },
  [UserStatus.BANNED]: { label: 'Bị khóa', color: 'bg-rose-50 text-rose-700' },
  [UserStatus.DELETED]: { label: 'Đã xóa', color: 'bg-slate-100 text-slate-700' },
};

const trustBarColors = {
  GOOD: 'bg-emerald-500',
  WARNING: 'bg-amber-500',
  HIGH_RISK: 'bg-red-500',
};

export function UserDetailDrawer({
  user,
  open,
  onOpenChange,
}: {
  user: AdminSystemUserDTO;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { sessionClaims } = useAuth();
  const canEditRole = getRoleFromClaims(sessionClaims) === 'admin';
  const profile = useAdminUserProfile(open ? user.id : undefined);
  const updateRole = useUpdateProfileRole();
  const ban = useBanUser();
  const unban = useUnbanUser();
  const [updatedRole, setUpdatedRole] = useState<SystemRole>();
  const [updatedStatus, setUpdatedStatus] = useState<UserStatus>();
  const role = updatedRole ?? user.role;
  const status = updatedStatus ?? user.status;
  const busy = ban.isPending || unban.isPending;
  const statusMeta = statusDisplay[status];
  const name = getFullName(user) || user.email || 'Người dùng';
  const stats = getTrustStats(user);
  const violations = [
    { label: 'Số lần bị chặn', recent: stats.recentHardBlockCount, total: stats.totalHardBlockCount },
    { label: 'Ngôn từ thù ghét', recent: stats.recentHateSpeechCount, total: stats.totalHateSpeechCount },
    { label: 'Vi phạm nghiêm trọng', recent: stats.recentSevereViolationCount, total: null },
    { label: 'Cảnh báo', recent: stats.recentWarningCount, total: stats.totalWarningCount },
  ];

  return (
    <AdminDetailDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Chi tiết người dùng"
      header={
        <div className="flex items-start gap-3">
          <DetailAvatar name={name} src={profile.data?.avatarUrl} className="size-14 text-lg" />
          <div className="min-w-0 space-y-2">
            <div>
              <p className="text-xl font-semibold [overflow-wrap:anywhere] text-slate-900">{name}</p>
              <p className="text-sm [overflow-wrap:anywhere] text-slate-500">{user.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="bg-sky-50 text-sky-700">{roleLabels[role]}</Badge>
              <Badge className={statusMeta.color}>{statusMeta.label}</Badge>
              <CopyId id={user.id} />
            </div>
          </div>
        </div>
      }
      footer={status === UserStatus.ACTIVE ? (
        <Button variant="destructive" disabled={busy} onClick={() => {
          ban.mutate(user.id, { onSuccess: () => setUpdatedStatus(UserStatus.BANNED) });
        }}>
          <Lock className="size-4" />
          {busy ? 'Đang xử lý…' : 'Khóa tài khoản'}
        </Button>
      ) : status === UserStatus.BANNED ? (
        <Button variant="outline" disabled={busy} onClick={() => {
          unban.mutate(user.id, { onSuccess: () => setUpdatedStatus(UserStatus.ACTIVE) });
        }}>
          <Unlock className="size-4" />
          {busy ? 'Đang xử lý…' : 'Mở khóa tài khoản'}
        </Button>
      ) : null}
    >
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">Tổng quan hoạt động</h3>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <DetailStat label="Ngày tham gia">{formatDateVN(user.createdAt)}</DetailStat>
          {profile.data?.postCount != null ? (
            <DetailStat label="Bài viết">{profile.data.postCount.toLocaleString('vi-VN')}</DetailStat>
          ) : null}
          {profile.data?.friendCount != null ? (
            <DetailStat label="Bạn bè">{profile.data.friendCount.toLocaleString('vi-VN')}</DetailStat>
          ) : null}
        </dl>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-200 p-4">
        <h3 className="text-sm font-semibold">Chỉ số uy tín &amp; Lịch sử vi phạm</h3>
        <div className="rounded-lg bg-slate-50 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm text-slate-600">
              Điểm uy tín <strong className="ml-1 text-2xl tabular-nums text-slate-900">{stats.trustScore}</strong> / 100
            </div>
            <TrustBadge stats={stats} showLabel />
          </div>
          <div
            role="progressbar"
            aria-label="Điểm uy tín"
            aria-valuenow={stats.trustScore}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 overflow-hidden rounded-full bg-slate-200"
          >
            <div className={cn('h-full rounded-full', trustBarColors[stats.trustLevel])} style={{ width: `${stats.trustScore}%` }} />
          </div>
        </div>
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 text-xs text-slate-500">
            <tr>
              <th scope="col" className="pb-2 text-left">Chỉ số</th>
              <th scope="col" className="px-1 pb-2 text-right">{stats.windowDays} ngày</th>
              <th scope="col" className="pb-2 text-right">Toàn thời gian</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {violations.map(({ label, recent, total }) => (
              <tr key={label}>
                <th scope="row" className="py-2 text-left font-normal">{label}</th>
                <td className="px-1 text-right tabular-nums">{recent}</td>
                <td className="text-right tabular-nums">
                  {total ?? <abbr className="no-underline" title="API chưa cung cấp số liệu toàn thời gian">—</abbr>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Button asChild variant="link" size="sm" className="h-auto px-0 text-sky-700">
          <Link href={{ pathname: '/admin/moderations', query: { userId: user.id } }}>
            Xem nhật ký kiểm duyệt <ArrowRight className="size-4" />
          </Link>
        </Button>
      </section>

      {canEditRole ? (
        <section className="space-y-2 rounded-xl border border-slate-200 p-4">
          <label htmlFor="drawer-system-role" className="text-sm font-semibold">Vai trò hệ thống</label>
          <Select value={role} disabled={updateRole.isPending} onValueChange={(value: SystemRole) => {
            if (value !== role) {
              updateRole.mutate({ userId: user.id, role: value }, { onSuccess: () => setUpdatedRole(value) });
            }
          }}>
            <SelectTrigger id="drawer-system-role"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.values(SystemRole).map((value) => (
                <SelectItem key={value} value={value}>{roleLabels[value]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </section>
      ) : null}
    </AdminDetailDrawer>
  );
}
