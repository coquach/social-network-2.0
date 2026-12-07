import type { UserTrustStatsDTO } from '@repo/shared';
import { Text, View } from 'react-native';

const levels = {
  GOOD: { label: 'Uy tín tốt', badge: 'bg-emerald-100 dark:bg-emerald-950', text: 'text-emerald-800 dark:text-emerald-300', bar: 'bg-emerald-500' },
  WARNING: { label: 'Cần lưu ý', badge: 'bg-amber-100 dark:bg-amber-950', text: 'text-amber-800 dark:text-amber-300', bar: 'bg-amber-500' },
  HIGH_RISK: { label: 'Rủi ro cao', badge: 'bg-rose-100 dark:bg-rose-950', text: 'text-rose-800 dark:text-rose-300', bar: 'bg-rose-500' },
};

export function AccountTrustCard({ stats, loading, onShowBlocked }: {
  stats?: UserTrustStatsDTO | null;
  loading: boolean;
  onShowBlocked: () => void;
}) {
  const level = stats ? levels[stats.trustLevel] : null;
  const days = stats?.windowDays ?? 30;
  const score = Math.max(0, Math.min(100, stats?.trustScore ?? 0));

  return (
    <View className="gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <Text accessibilityRole="header" className="text-base font-semibold text-slate-900 dark:text-slate-100">
        Điểm uy tín tài khoản
      </Text>
      {stats && level ? (
        <>
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Text className="text-slate-600 dark:text-slate-300">
              <Text className="text-3xl font-bold text-slate-900 dark:text-slate-100">{stats.trustScore}</Text> / 100
            </Text>
            <View className={`rounded-full px-3 py-1 ${level.badge}`}>
              <Text className={`text-xs font-semibold ${level.text}`}>{level.label}</Text>
            </View>
          </View>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Điểm uy tín tài khoản"
            accessibilityValue={{ min: 0, max: 100, now: score }}
            className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
          >
            <View className={`h-full rounded-full ${level.bar}`} style={{ width: `${score}%` }} />
          </View>
          <Text className="text-xs leading-5 text-slate-600 dark:text-slate-300">
            {days} ngày qua · <Text className="font-semibold">{stats.recentHardBlockCount}</Text> bị chặn · <Text className="font-semibold">{stats.recentWarningCount}</Text> cảnh báo
          </Text>
          {stats.trustLevel !== 'GOOD' || stats.recentHardBlockCount > 0 ? (
            <View className="gap-0.5 rounded-xl bg-amber-50 px-3 py-2 dark:bg-amber-950">
              <Text className="text-xs leading-[17px] text-amber-900 dark:text-amber-200">
                Bạn có {stats.recentHardBlockCount} vi phạm trong {days} ngày qua. Điểm uy tín sẽ tự động hồi phục nếu không phát sinh vi phạm mới.
              </Text>
              <Text accessibilityRole="link" onPress={onShowBlocked} className="self-start py-1 text-xs font-bold text-amber-950 dark:text-amber-100">
                Xem nội dung bị chặn →
              </Text>
            </View>
          ) : null}
        </>
      ) : (
        <Text className="text-sm text-slate-500 dark:text-slate-400">
          {loading ? 'Đang tải điểm uy tín…' : 'Tạm thời chưa tải được dữ liệu điểm uy tín.'}
        </Text>
      )}
    </View>
  );
}
