"use client";

import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { useAdminGroups, useGroupModeration } from "@/hooks/admin/use-admin-group";
import {
  AdminGroupQuery,
  GroupMemberRange,
} from "@/lib/actions/admin/admin-group-action";
import { AdminGroupDTO, GroupStatus } from "@repo/shared";
import { LogType } from "@/models/log/logDTO";
import { AdminActivityLog } from "../_components/admin-activity-log";
import { GroupDetailDrawer } from "./_components/group-detail-dialog";
import { useDetailSelection } from "../_components/use-detail-selection";
import { GroupReportsDrawer } from "./_components/group-reports-drawer";
import { GroupsTable } from "./_components/groups-table";
import { GroupsToolbar } from "./_components/groups-toolbar";

export default function AdminGroupsPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const paramsString = searchParams?.toString() ?? "";

  const parseFilterFromParams = React.useCallback(
    (paramsStr: string): AdminGroupQuery => {
      const sp = new URLSearchParams(paramsStr);
      const page = Number(sp.get("page") ?? "1");
      const limit = Number(sp.get("limit") ?? "8");
      const name = sp.get("name") || undefined;
      const status = sp.get("status") || undefined;
      const memberRange = sp.get("memberRange") || undefined;
      return {
        page: Number.isFinite(page) && page > 0 ? page : 1,
        limit: Number.isFinite(limit) && limit > 0 ? limit : 8,
        name,
        status: status as GroupStatus | undefined,
        memberRange: memberRange as GroupMemberRange | undefined,
      };
    },
    []
  );

  const [filter, setFilter] = React.useState<AdminGroupQuery>(() =>
    parseFilterFromParams(paramsString)
  );
  const [selectedGroup, setSelectedGroup] =
    React.useState<AdminGroupDTO | null>(null);
  const { detail, showDetail, setDetailOpen } = useDetailSelection<AdminGroupDTO>();

  const groupsQuery = useAdminGroups(filter);
  const groups = groupsQuery.data?.data ?? [];
  const total = groupsQuery.data?.total ?? 0;
  const page = groupsQuery.data?.page ?? filter.page ?? 1;
  const pageSize = groupsQuery.data?.limit ?? filter.limit ?? 8;

  const { banMutation, unbanMutation, updateStatusLocally } =
    useGroupModeration();

  const handleFilterChange = React.useCallback(
    (changes: Partial<AdminGroupQuery>) => {
      setFilter((prev) => ({ ...prev, page: 1, ...changes }));
    },
    []
  );

  const handlePageChange = React.useCallback((nextPage: number) => {
    setFilter((prev) => ({ ...prev, page: nextPage }));
  }, []);

  const handleReset = React.useCallback(() => {
    setFilter((prev) => ({ page: 1, limit: prev.limit ?? 8 }));
  }, []);

  React.useEffect(() => {
    const params = new URLSearchParams();
    params.set("page", String(filter.page ?? 1));
    params.set("limit", String(filter.limit ?? 8));
    if (filter.name) params.set("name", filter.name);
    if (filter.status) params.set("status", filter.status);
    if (filter.memberRange) params.set("memberRange", filter.memberRange);
    const next = params.toString();
    if (next !== paramsString) {
      router.replace(`?${next}`, { scroll: false });
    }
  }, [filter, router, paramsString]);

  React.useEffect(() => {
    const next = parseFilterFromParams(paramsString);
    setFilter((prev) => {
      const same =
        prev.page === next.page &&
        prev.limit === next.limit &&
        prev.name === next.name &&
        prev.status === next.status &&
        prev.memberRange === next.memberRange;
      return same ? prev : next;
    });
  }, [paramsString, parseFilterFromParams]);

  const handleBan = React.useCallback(
    (group: AdminGroupDTO) => {
      updateStatusLocally(group.id, GroupStatus.BANNED);
      banMutation.mutate(group.id);
    },
    [updateStatusLocally, banMutation]
  );

  const handleUnban = React.useCallback(
    (group: AdminGroupDTO) => {
      updateStatusLocally(group.id, GroupStatus.ACTIVE);
      unbanMutation.mutate(group.id);
    },
    [updateStatusLocally, unbanMutation]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-sky-600">Quản lý nhóm</h1>
          <p className="text-sm text-slate-500">
            Theo dõi sức khỏe cộng đồng, báo cáo vi phạm và trạng thái duyệt
            nhóm.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-sky-100 bg-white p-4 shadow-sm">
        <GroupsToolbar
          filter={filter}
          onFilterChange={handleFilterChange}
          onReset={handleReset}
          loading={groupsQuery.isLoading}
        />
        <div className="mt-4">
          <GroupsTable
            groups={groups}
            loading={groupsQuery.isLoading || groupsQuery.isFetching}
            page={page}
            pageSize={pageSize}
            total={total}
            onPageChange={handlePageChange}
            onViewReports={(group) => setSelectedGroup(group)}
            onViewDetail={showDetail}
            onBanGroup={handleBan}
            onUnbanGroup={handleUnban}
          />
        </div>
      </div>

      <AdminActivityLog
        title="Log hoạt động nhóm"
        description="Theo dõi thao tác quản trị liên quan đến nhóm."
        filter={{ logType: LogType.GROUP_LOG, limit: 10 }}
        emptyMessage="Chưa có hoạt động nào liên quan đến nhóm."
      />

      <GroupReportsDrawer
        groupId={selectedGroup?.id}
        groupName={selectedGroup?.name}
        open={!!selectedGroup}
        onOpenChange={(open) => {
          if (!open) setSelectedGroup(null);
        }}
      />

      {detail ? (
        <GroupDetailDrawer
          key={detail.key}
          group={detail.record}
          open={detail.open}
          onOpenChange={setDetailOpen}
        />
      ) : null}
    </div>
  );
}
