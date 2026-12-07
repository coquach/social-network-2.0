import { Image } from 'expo-image';
import { formatAbsoluteTime, type ContentModerationDTO, type PostModerationAction } from '@repo/shared';
import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';

export const actionLabels: Record<PostModerationAction, string> = {
  ALLOW: 'Cho phép',
  ALLOW_WITH_WARNING: 'Cho phép kèm cảnh báo',
  ALLOW_WITH_SUPPORT: 'Cho phép kèm hỗ trợ',
  HARD_BLOCK: 'Chặn hiển thị',
};

export const targetLabels: Record<string, string> = {
  POST: 'Bài viết',
  COMMENT: 'Bình luận',
  SHARE: 'Chia sẻ',
};

const actionStyles: Record<string, { border: string; badge: string; text: string }> = {
  ALLOW: { border: 'border-l-emerald-400', badge: 'bg-emerald-50 dark:bg-emerald-950', text: 'text-emerald-800 dark:text-emerald-300' },
  ALLOW_WITH_WARNING: { border: 'border-l-amber-400', badge: 'bg-amber-50 dark:bg-amber-950', text: 'text-amber-800 dark:text-amber-300' },
  ALLOW_WITH_SUPPORT: { border: 'border-l-violet-400', badge: 'bg-violet-50 dark:bg-violet-950', text: 'text-violet-800 dark:text-violet-300' },
  HARD_BLOCK: { border: 'border-l-rose-500', badge: 'bg-rose-50 dark:bg-rose-950', text: 'text-rose-800 dark:text-rose-300' },
};
const neutralStyle = { border: 'border-l-slate-300', badge: 'bg-slate-100 dark:bg-slate-800', text: 'text-slate-600 dark:text-slate-300' };
const decisionLabels: Record<string, string> = {
  NO_VIOLATION: 'Không vi phạm',
  VIOLATION: 'Vi phạm',
  APPROVED: 'Đã phê duyệt',
  REJECTED: 'Từ chối',
};

export const ModerationHistoryItem = memo(function ModerationHistoryItem({
  item,
  onOpenDetail,
}: {
  item: ContentModerationDTO;
  onOpenDetail: (id: string, appeal: boolean) => void;
}) {
  const action = item.action?.toUpperCase();
  const style = actionStyles[action ?? ''] ?? neutralStyle;
  const actionLabel = actionLabels[action as PostModerationAction] ?? 'Không xác định';
  const decisionLabel = decisionLabels[item.finalDecision?.toUpperCase() ?? ''];
  const canAppeal = action === 'HARD_BLOCK' || action === 'ALLOW_WITH_WARNING';
  const reason = (item.violations.map((violation) => violation.reason?.trim()).filter(Boolean).join(' · ') || item.displayMessage || '').trim();
  const compliant = action === 'ALLOW' && (!reason || ['no_violation', 'không có mô tả lý do'].includes(reason.toLowerCase()));
  const preview = item.targetPreview;
  const image = preview?.imageUrl as string | { url?: string } | undefined;
  const imageUrl = typeof image === 'string' ? image : image?.url;

  return (
    <View className={`my-1 gap-2.5 rounded-xl border border-l-4 border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 ${style.border}`}>
      <View className="flex-row flex-wrap items-center gap-1.5">
        <Text className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {targetLabels[item.targetType] ?? item.targetType}
        </Text>
        <Text className={`rounded-full px-2 py-1 text-xs font-medium ${style.badge} ${style.text}`}>{actionLabel}</Text>
        {decisionLabel ? <Text className="text-xs text-slate-500 dark:text-slate-400">{decisionLabel}</Text> : null}
      </View>
      <Text className="text-xs text-slate-500 dark:text-slate-400">
        {formatAbsoluteTime(item.createdAt, 'dd/MM/yyyy HH:mm')}
      </Text>
      <Text numberOfLines={3} className={`text-sm leading-5 ${compliant ? 'text-slate-500 dark:text-slate-400' : 'text-slate-700 dark:text-slate-300'}`}>
        {compliant ? 'Nội dung tuân thủ tiêu chuẩn cộng đồng' : reason || 'Không có mô tả lý do'}
      </Text>
      {preview?.content || imageUrl ? (
        <View className="flex-row gap-2 rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
          {imageUrl ? <Image source={imageUrl} style={{ width: 40, height: 40, borderRadius: 6 }} contentFit="cover" accessibilityLabel="Ảnh nội dung gốc" /> : null}
          <View className="min-w-0 flex-1">
            <Text className="text-xs font-medium text-slate-500 dark:text-slate-400">Nội dung gốc</Text>
            <Text numberOfLines={3} className="text-sm text-slate-700 dark:text-slate-300">{preview?.content || 'Hình ảnh'}</Text>
          </View>
        </View>
      ) : null}
      <View className="flex-row flex-wrap justify-end gap-2">
        <Pressable accessibilityRole="button" className="min-h-11 justify-center rounded-lg px-3" onPress={() => onOpenDetail(item.id, false)}>
          <Text className="text-sm font-semibold text-sky-700 dark:text-sky-300">Xem chi tiết</Text>
        </Pressable>
        {canAppeal ? (
          <Pressable accessibilityRole="button" className="min-h-11 justify-center rounded-lg bg-sky-700 px-3" onPress={() => onOpenDetail(item.id, true)}>
            <Text className="text-sm font-semibold text-white">Kháng cáo</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
});
