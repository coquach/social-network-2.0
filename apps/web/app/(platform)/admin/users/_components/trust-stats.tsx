import { AlertTriangle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import type { AdminSystemUserDTO, UserTrustStatsDTO } from '@/models/user/admin-userDTO';

export type TrustLevel = UserTrustStatsDTO['trustLevel'];

const defaultTrustStats: UserTrustStatsDTO = {
  trustScore: 100,
  trustLevel: 'GOOD',
  windowDays: 30,
  recentHardBlockCount: 0,
  recentHateSpeechCount: 0,
  recentSevereViolationCount: 0,
  recentWarningCount: 0,
  totalHardBlockCount: 0,
  totalHateSpeechCount: 0,
  totalWarningCount: 0,
};

export function getTrustStats(user: AdminSystemUserDTO): UserTrustStatsDTO {
  return user.trustStats ?? defaultTrustStats;
}

const trustLevelStyles = {
  GOOD: {
    label: 'Tốt',
    className: 'bg-emerald-50 text-emerald-700 hover:bg-emerald-50',
  },
  WARNING: {
    label: 'Cần theo dõi',
    className: 'bg-amber-50 text-amber-900 hover:bg-amber-50',
  },
  HIGH_RISK: {
    label: 'Rủi ro cao',
    className: 'bg-red-50 text-red-700 hover:bg-red-50',
  },
};

export function TrustBadge({ stats, showLabel = false }: {
  stats: UserTrustStatsDTO;
  showLabel?: boolean;
}) {
  const { label, className } = trustLevelStyles[stats.trustLevel];

  return (
    <Badge className={`inline-flex items-center gap-1.5 ${className}`}>
      {stats.trustLevel !== 'GOOD' ? (
        <AlertTriangle className="size-3.5" aria-hidden="true" />
      ) : null}
      <span className={showLabel ? undefined : 'sr-only'}>{label}</span>
      {showLabel ? null : <span>{stats.trustScore}/100</span>}
    </Badge>
  );
}
