'use client';

import * as React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BadgeCheck,
  Ban,
  Eye,
  Lock,
  Shield,
  Trash2,
  Unlock,
  UserCheck,
} from 'lucide-react';
import clsx from 'clsx';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

import {
  ColumnDef,
  SortingState,
  VisibilityState,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';

import {
  SystemRole,
  UserStatus,
} from '@repo/shared';
import { formatDateVN, getFullName } from '@/utils/user.utils';
import { AdminPagination } from '../../_components/pagination';
import { ConfirmActionDialog } from '../../_components/confirm-action-dialog';
import { UserDetailDrawer } from './user-detail-dialog';
import { useDetailSelection } from '../../_components/use-detail-selection';
import { useBanUser, useUnbanUser } from '@/hooks/admin/use-admin-users';
import { Loader } from '@/components/loader-componnet';
import { DataTableToolbar } from '../../_components/data-table-toolbar';
import type { AdminSystemUserDTO } from '@/models/user/admin-userDTO';
import { getTrustStats, TrustBadge } from './trust-stats';

function TrustCell({ user }: { user: AdminSystemUserDTO }) {
  const stats = getTrustStats(user);
  const { recentHardBlockCount, recentWarningCount } = stats;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div tabIndex={0} className="space-y-1">
          <TrustBadge stats={stats} />
          {recentHardBlockCount > 0 || recentWarningCount > 0 ? (
            <p className="text-xs text-muted-foreground">
              Chặn: {recentHardBlockCount} · Cảnh báo: {recentWarningCount}
            </p>
          ) : null}
        </div>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs space-y-1">
        <p>
          Trong {stats.windowDays} ngày: Chặn {recentHardBlockCount} (Thù ghét:{' '}
          {stats.recentHateSpeechCount}, Nghiêm trọng:{' '}
          {stats.recentSevereViolationCount}), Cảnh báo {recentWarningCount}.
        </p>
        <p>
          Toàn thời gian: Tổng chặn {stats.totalHardBlockCount} | Tổng thù ghét{' '}
          {stats.totalHateSpeechCount} | Tổng cảnh báo {stats.totalWarningCount}.
        </p>
      </TooltipContent>
    </Tooltip>
  );
}

function StatusBadge({ status }: { status: UserStatus }) {
  if (status === UserStatus.ACTIVE)
    return (
      <Badge className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-50">
        <BadgeCheck className="h-3.5 w-3.5" />
        Hoạt động
      </Badge>
    );

  if (status === UserStatus.BANNED)
    return (
      <Badge className="inline-flex items-center gap-1.5 bg-rose-50 text-rose-700 hover:bg-rose-50">
        <Ban className="h-3.5 w-3.5" />
        Bị khóa
      </Badge>
    );

  return (
    <Badge className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 hover:bg-slate-100 dark:bg-muted dark:text-muted-foreground dark:hover:bg-slate-700">
      <Trash2 className="h-3.5 w-3.5" />
      Đã xóa
    </Badge>
  );
}

function RoleBadge({ role }: { role: SystemRole }) {
  const roleStyles: Record<
    SystemRole,
    { label: string; className: string; icon: React.ReactNode }
  > = {
    [SystemRole.ADMIN]: {
      label: 'Quản trị',
      className: 'bg-amber-50 text-amber-700 border-amber-200',
      icon: <Shield className="h-3.5 w-3.5" />,
    },
    [SystemRole.MODERATOR]: {
      label: 'Kiểm duyệt viên',
      className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      icon: <UserCheck className="h-3.5 w-3.5" />,
    },
    [SystemRole.USER]: {
      label: 'Người dùng',
      className: 'bg-sky-50 text-sky-700 border-sky-200',
      icon: <BadgeCheck className="h-3.5 w-3.5" />,
    },
  };

  const roleStyle = roleStyles[role];

  return (
    <Badge
      variant="outline"
      className={`inline-flex items-center gap-1.5 ${roleStyle.className}`}
    >
      {roleStyle.icon}
      {roleStyle.label}
    </Badge>
  );
}

export type UsersTableProps = {
  users: AdminSystemUserDTO[];
  page: number;
  pageSize: number;
  total: number;
  loading?: boolean;
  onPageChange: (page: number) => void;
};

type ActionType = 'ban' | 'unban' | 'delete';

export function UsersTable({
  users,
  page,
  pageSize,
  total,
  loading,
  onPageChange,
}: UsersTableProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const { detail, showDetail, setDetailOpen } = useDetailSelection<AdminSystemUserDTO>();
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>({ recentViolations: false });

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [confirmUser, setConfirmUser] = React.useState<AdminSystemUserDTO | null>(
    null
  );
  const [actionType, setActionType] = React.useState<ActionType | null>(null);

  const banMutation = useBanUser();
  const unbanMutation = useUnbanUser();

  const actionLoading = banMutation.isPending || unbanMutation.isPending;
  React.useEffect(() => {
    if (page > totalPages) onPageChange(totalPages);
  }, [page, totalPages, onPageChange]);

  const openConfirm = (type: ActionType, user: AdminSystemUserDTO) => {
    setActionType(type);
    setConfirmUser(user);
    setConfirmOpen(true);
  };

  const handleConfirm = async () => {
    if (!confirmUser || !actionType) return;

    try {
      if (actionType === 'ban') {
        await banMutation.mutateAsync(confirmUser.id);
      } else if (actionType === 'unban') {
        await unbanMutation.mutateAsync(confirmUser.id);
      } else {
        // await deleteMutation.mutateAsync(confirmUser.id)
        console.log('TODO delete', confirmUser.id);
      }
    } finally {
      setConfirmOpen(false);
      setConfirmUser(null);
      setActionType(null);
    }
  };

  const confirmTitle = (() => {
    if (!confirmUser || !actionType) return '';
    const name = getFullName(confirmUser) || confirmUser.email;
    if (actionType === 'ban') return `Khóa tài khoản ${name}?`;
    if (actionType === 'unban') return `Mở khóa tài khoản ${name}?`;
    return `Xóa người dùng ${name}?`;
  })();

  const confirmDescription = (() => {
    if (!confirmUser || !actionType) return '';
    if (actionType === 'ban')
      return 'Người dùng sẽ không thể đăng nhập và sử dụng các tính năng cho đến khi được mở khóa.';
    if (actionType === 'unban')
      return 'Người dùng sẽ có thể đăng nhập và hoạt động bình thường trở lại.';
    return 'Hành động này không thể hoàn tác.';
  })();

  const confirmText =
    actionType === 'delete' ? 'Xóa' : actionType === 'ban' ? 'Khóa' : 'Mở khóa';
  const confirmVariant =
    actionType === 'delete' || actionType === 'ban' ? 'destructive' : 'default';

  const columns = React.useMemo<ColumnDef<AdminSystemUserDTO>[]>(
    () => [
      {
        id: 'id',
        header: 'ID',
        enableSorting: false,
        accessorFn: (row) => row.id,
        cell: ({ row }) => (
          <div className="max-w-20 truncate font-medium text-slate-700 xl:max-w-24">
            {row.original.id}
          </div>
        ),
      },
      {
        id: 'name',
        header: 'Tên người dùng',
        accessorFn: (row) => getFullName(row) ?? '',
        cell: ({ row }) => (
          <div className="text-slate-800">{getFullName(row.original)}</div>
        ),
      },
      {
        accessorKey: 'email',
        header: 'Email',
        cell: ({ row }) => (
          <div className="max-w-40 truncate text-slate-600 2xl:max-w-56" title={row.original.email}>
            {row.original.email}
          </div>
        ),
      },
      {
        accessorKey: 'role',
        header: 'Vai trò',
        enableSorting: false,
        cell: ({ row }) => <RoleBadge role={row.original.role} />,
      },
      {
        id: 'createdAt',
        header: 'Ngày tham gia',

        accessorFn: (row) => row.createdAt,
        cell: ({ row }) => (
          <div className="text-slate-600">
            {formatDateVN(row.original.createdAt)}
          </div>
        ),
      },
      {
        id: 'trustScore',
        header: 'Uy tín (30d)',
        accessorFn: (user) => getTrustStats(user).trustScore,
        sortingFn: 'basic',
        sortDescFirst: false,
        cell: ({ row }) => <TrustCell user={row.original} />,
      },
      {
        id: 'recentViolations',
        header: 'Vi phạm (30d)',
        enableSorting: false,
        cell: ({ row }) => {
          const stats = getTrustStats(row.original);

          return (
            <span className="text-xs text-muted-foreground">
              Chặn: {stats.recentHardBlockCount} (Thù ghét: {stats.recentHateSpeechCount})
              {' | '}Cảnh báo: {stats.recentWarningCount}
            </span>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        enableSorting: false,
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: 'Hành động',
        enableHiding: false,
        enableSorting: false,
        cell: ({ row }) => (
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="secondary"
                    size="icon"
                    className="h-9 w-9 bg-sky-50 text-sky-700 shadow-sm ring-1 ring-sky-100 hover:bg-sky-100"
                    onClick={() => showDetail(row.original)}
                    aria-label="Xem thông tin"
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" align="center">
                  Xem thông tin
                </TooltipContent>
              </Tooltip>

              {row.original.status === UserStatus.BANNED ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="secondary"
                      size="icon"
                      className="h-9 w-9 bg-emerald-50 text-emerald-700 shadow-sm ring-1 ring-emerald-100 hover:bg-emerald-100"
                      onClick={() => openConfirm('unban', row.original)}
                      aria-label="Mở khóa tài khoản"
                      disabled={actionLoading}
                    >
                      <Unlock className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" align="center">
                    Mở khóa
                  </TooltipContent>
                </Tooltip>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="secondary"
                      size="icon"
                      className={clsx(
                        'h-9 w-9 shadow-sm ring-1',
                        getTrustStats(row.original).trustLevel === 'HIGH_RISK'
                          ? 'bg-red-50 text-red-700 ring-red-300 hover:bg-red-100'
                          : 'bg-rose-50 text-rose-700 ring-rose-100 hover:bg-rose-100'
                      )}
                      onClick={() => openConfirm('ban', row.original)}
                      aria-label="Khóa tài khoản"
                      disabled={
                        row.original.status === UserStatus.DELETED ||
                        actionLoading
                      }
                    >
                      <Lock className="h-4 w-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent side="top" align="center">
                    Khóa tài khoản
                  </TooltipContent>
                </Tooltip>
              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="secondary"
                    size="icon"
                    className="h-9 w-9 bg-slate-100 text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-200 dark:bg-muted dark:ring-border dark:text-muted-foreground dark:hover:bg-slate-700"
                    onClick={() => openConfirm('delete', row.original)}
                    aria-label="Xóa người dùng"
                    disabled={
                      row.original.status === UserStatus.DELETED ||
                      actionLoading
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" align="center">
                  Xóa người dùng
                </TooltipContent>
              </Tooltip>
            </div>
          </div>
        ),
      },
    ],
    [actionLoading, showDetail]
  );

  const table = useReactTable({
    data: users,
    columns,
    state: {
      sorting,
      columnVisibility,
    },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <TooltipProvider delayDuration={150}>
      <DataTableToolbar table={table} />
      <div className="overflow-x-auto rounded-xl border border-sky-100">
        <Table className="min-w-[720px] [&_td]:whitespace-normal">
          <TableHeader className="bg-sky-50">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const isIdColumn = header.column.id === 'id';
                  const isActions = header.column.id === 'actions';
                  const sortDirection = header.column.getIsSorted();
                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        sortDirection
                          ? sortDirection === 'asc' ? 'ascending' : 'descending'
                          : undefined
                      }
                      className={clsx(
                        isIdColumn && 'w-24',
                        isActions && 'w-32 text-center'
                      )}
                    >
                      {header.isPlaceholder ? null : header.column.getCanSort() ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="-ml-3 h-8"
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                          {sortDirection === 'asc' ? (
                            <ArrowUp className="ml-2 h-3.5 w-3.5" />
                          ) : sortDirection === 'desc' ? (
                            <ArrowDown className="ml-2 h-3.5 w-3.5" />
                          ) : (
                            <ArrowUpDown className="ml-2 h-3.5 w-3.5" />
                          )}
                        </Button>
                      ) : (
                        flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>

          <TableBody>
            {!loading &&
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id} className="hover:bg-sky-50/60">
                  {row.getVisibleCells().map((cell) => {
                    const isIdColumn = cell.column.id === 'id';
                    const isActions = cell.column.id === 'actions';
                    return (
                      <TableCell
                        key={cell.id}
                        className={clsx(
                          isIdColumn && 'w-24',
                          isActions && 'text-center'
                        )}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}

            {!loading && table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={table.getVisibleLeafColumns().length}
                  className="py-10 text-center text-slate-500"
                >
                  Không có người dùng nào được tìm thấy.
                </TableCell>
              </TableRow>
            ) : null}

            {loading ? (
              <TableRow>
                <TableCell
                  colSpan={table.getVisibleLeafColumns().length}
                  className="py-6 text-center text-slate-500"
                >
                  <Loader />
                  Đang tải dữ liệu...
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>

      <AdminPagination
        page={page}
        pageSize={pageSize}
        total={total}
        entityLabel="người dùng"
        onPageChange={onPageChange}
      />

      {detail ? (
        <UserDetailDrawer
          key={detail.key}
          user={detail.record}
          open={detail.open}
          onOpenChange={setDetailOpen}
        />
      ) : null}

      <ConfirmActionDialog
        open={confirmOpen}
        onOpenChange={(v) => {
          if (!v) {
            setConfirmOpen(false);
            setConfirmUser(null);
            setActionType(null);
          } else setConfirmOpen(true);
        }}
        title={confirmTitle}
        description={confirmDescription}
        confirmText={confirmText}
        cancelText="Hủy"
        confirmVariant={confirmVariant}
        onConfirm={handleConfirm}
      />
    </TooltipProvider>
  );
}
