import { Button } from '@/components/ui/button';
import { useAdminUserProfile } from '@/hooks/admin/use-admin-users';
import { getFullName } from '@/utils/user.utils';

import { AdminReportCard, type AdminReport } from './admin-report-card';

function DetailReportRow({ report }: { report: AdminReport }) {
  const { data: reporter } = useAdminUserProfile(report.reporterId || undefined);

  return (
    <li>
      <AdminReportCard
        report={report}
        showFullReason
        reporterName={reporter ? getFullName(reporter) : undefined}
      />
    </li>
  );
}

export function DetailReports({
  reports,
  total,
  loading,
  failed,
  hasMore,
  loadingMore,
  onLoadMore,
  onRetry,
}: {
  reports: AdminReport[];
  total?: number;
  loading: boolean;
  failed: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onRetry: () => void;
}) {
  const count = total ?? reports.length;
  const countLabel = total === undefined && hasMore ? `Ít nhất ${count}` : count;

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Báo cáo vi phạm</h3>
        {count > 0 ? (
          <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">
            {countLabel} báo cáo từ người dùng
          </span>
        ) : null}
      </div>
      {loading ? <p role="status" className="text-sm text-slate-500">Đang tải báo cáo…</p> : null}
      {failed ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-rose-700">
          Không thể tải báo cáo.
          <Button variant="outline" size="sm" onClick={onRetry}>Thử lại</Button>
        </div>
      ) : null}
      {!loading && !failed && reports.length === 0 ? (
        <p className="text-sm text-slate-500">Chưa có báo cáo nào.</p>
      ) : null}
      {reports.length > 0 ? (
        <ul className="space-y-2">
          {reports.map((report) => (
            <DetailReportRow key={report.id} report={report} />
          ))}
        </ul>
      ) : null}
      {hasMore ? (
        <Button variant="outline" size="sm" onClick={onLoadMore} disabled={loadingMore}>
          {loadingMore ? 'Đang tải…' : 'Tải thêm báo cáo'}
        </Button>
      ) : null}
    </section>
  );
}
