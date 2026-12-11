'use client';

import { Badge } from '@/components/ui/badge';
import { ReportDTO, ReportStatus } from '@repo/shared';
import { GroupReportDTO } from '@repo/shared';

export type AdminReport = ReportDTO | GroupReportDTO;

type AdminReportCardProps = {
  report: AdminReport;
  showFullReason?: boolean;
  reporterName?: string;
};

const statusMeta: Record<string, { label: string; className: string }> = {
  [ReportStatus.PENDING]: {
    label: 'Chờ',
    className: 'bg-amber-100 text-amber-700 hover:bg-amber-100',
  },
  [ReportStatus.RESOLVED]: {
    label: 'Đã xử lý',
    className: 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100',
  },
  [ReportStatus.REJECTED]: {
    label: 'Bỏ qua',
    className: 'bg-slate-100 text-slate-700 hover:bg-slate-100 dark:bg-muted dark:text-muted-foreground dark:hover:bg-slate-700',
  },
};

const resolveStatus = (status?: string) => {
  if (!status) return ReportStatus.PENDING;
  if (Object.values(ReportStatus).includes(status as ReportStatus)) return status as ReportStatus;
  return status as ReportStatus;
};

export function AdminReportCard({ report, showFullReason = false, reporterName }: AdminReportCardProps) {
  const statusKey = resolveStatus(report.status);
  const meta = statusMeta[statusKey] ?? statusMeta[ReportStatus.PENDING];

  return (
    <div className="rounded-xl border border-slate-100 bg-white p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-sky-50 text-sky-700 hover:bg-sky-50">{report.targetType}</Badge>
            <Badge variant="secondary" className={meta.className}>
              {meta.label}
            </Badge>
            <span className="text-xs text-slate-400">#{report.id}</span>
          </div>

          <div className={`whitespace-pre-wrap [overflow-wrap:anywhere] text-sm text-slate-700 ${showFullReason ? '' : 'line-clamp-2'}`}>
            {report.reason || 'Chưa có lý do'}
          </div>

          <div className="flex flex-wrap items-center gap-2 [overflow-wrap:anywhere] text-xs text-slate-500">
            <span>{new Date(report.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}</span>
            {report.reporterId ? (
              <span title={report.reporterId}>• Người báo cáo: {reporterName || report.reporterId}</span>
            ) : null}
            {'groupId' in report && report.groupId ? <span>• Nhóm: {report.groupId}</span> : null}
            {'targetId' in report && report.targetId ? <span>• ID: {report.targetId}</span> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
