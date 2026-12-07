import { ArrowDown } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import type { UserTrustStatsDTO } from '@/models/user/admin-userDTO';

const trustLevels = {
  GOOD: {
    label: 'Uy tín tốt',
    badge: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    progress: '[&>div]:bg-emerald-500',
  },
  WARNING: {
    label: 'Cần lưu ý',
    badge: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    progress: '[&>div]:bg-amber-500',
  },
  HIGH_RISK: {
    label: 'Rủi ro cao',
    badge: 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
    progress: '[&>div]:bg-rose-500',
  },
};

export function AccountTrustCard({ stats, loading, onShowBlocked }: {
  stats?: UserTrustStatsDTO | null;
  loading: boolean;
  onShowBlocked: () => void;
}) {
  const level = stats ? trustLevels[stats.trustLevel] : null;
  const windowDays = stats?.windowDays ?? 30;

  return (
    <section aria-labelledby="account-trust-heading" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950 sm:p-5">
      <h2 id="account-trust-heading" className="text-base font-semibold">Điểm uy tín tài khoản</h2>
      {stats && level ? (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="tabular-nums text-slate-500 dark:text-slate-400">
                  <strong className="text-3xl text-slate-950 dark:text-slate-50">{stats.trustScore}</strong> / 100
                </p>
                <Badge className={level.badge}>{level.label}</Badge>
              </div>
              <Progress value={stats.trustScore} aria-label="Điểm uy tín tài khoản" className={cn('bg-slate-100 dark:bg-slate-800', level.progress)} />
            </div>
            <dl className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
              <div>
                <dt className="text-xs text-slate-600 dark:text-slate-400">Bị chặn · {windowDays} ngày</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{stats.recentHardBlockCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-600 dark:text-slate-400">Cảnh báo · {windowDays} ngày</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{stats.recentWarningCount}</dd>
              </div>
            </dl>
          </div>
          {stats.trustLevel !== 'GOOD' || stats.recentHardBlockCount > 0 ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
              Bạn có {stats.recentHardBlockCount} vi phạm trong {windowDays} ngày qua. Điểm uy tín sẽ tự động hồi phục nếu không phát sinh vi phạm mới.
            </div>
          ) : null}
          <Button variant="outline" size="sm" className="border-cyan-200 text-cyan-800 hover:bg-cyan-50 dark:border-cyan-900 dark:text-cyan-300 dark:hover:bg-cyan-950" onClick={onShowBlocked}>
            Xem các nội dung bị chặn <ArrowDown className="size-4" />
          </Button>
        </>
      ) : (
        <p role="status" className="text-sm text-slate-500 dark:text-slate-400">
          {loading ? 'Đang tải điểm uy tín…' : 'Tạm thời chưa tải được dữ liệu điểm uy tín.'}
        </p>
      )}
    </section>
  );
}
