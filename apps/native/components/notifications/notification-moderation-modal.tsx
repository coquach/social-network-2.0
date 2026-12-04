import { Ionicons } from '@expo/vector-icons';
import { NotificationDTO, resolveNotificationDisplay } from '@repo/shared';
import React from 'react';
import { Text, View } from 'react-native';
import { PrimaryButton } from '~/components/ui/app-button';
import { AppModal } from '~/components/ui/app-modal';

interface NotificationModerationModalProps {
  notif: NotificationDTO | null;
  visible: boolean;
  onClose: () => void;
}

function pickString(
  meta: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const val = meta[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

export function NotificationModerationModal({
  notif,
  visible,
  onClose,
}: NotificationModerationModalProps) {
  if (!notif) return null;

  const display = resolveNotificationDisplay(notif);
  const meta = display.metadata;

  const reason =
    pickString(meta, [
      'reason',
      'moderationReason',
      'violationReason',
      'detail',
    ]) ?? display.displayMessage;
  const targetType = pickString(meta, ['targetType', 'contentType']);
  const actionTaken = pickString(meta, ['action', 'decision', 'status']);
  const contentPreview = pickString(meta, [
    'contentPreview',
    'content',
    'snippet',
  ]);

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      variant="danger"
      title={display.displayTitle}
      description={display.relativeTime}
      footer={
        <PrimaryButton label="Đã hiểu" onPress={onClose} className="w-full" />
      }
    >
      <View className="gap-3">
        {reason ? (
          <View className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-100 dark:border-rose-500/20 p-3.5">
            <View className="flex-row items-center gap-1.5 mb-1">
              <Ionicons name="shield-outline" size={14} color="#be123c" />
              <Text className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                Lý do kiểm duyệt
              </Text>
            </View>
            <Text className="text-sm text-slate-700 dark:text-app-fg-dark leading-5">
              {reason}
            </Text>
          </View>
        ) : null}

        {(targetType || actionTaken) && (
          <View className="flex-row gap-2">
            {targetType && (
              <View className="flex-1 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-app-border-dark p-3">
                <Text className="text-[11px] text-slate-400">Loại nội dung</Text>
                <Text className="text-xs font-semibold text-slate-700 dark:text-app-fg-dark mt-0.5">
                  {targetType}
                </Text>
              </View>
            )}
            {actionTaken && (
              <View className="flex-1 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-app-border-dark p-3">
                <Text className="text-[11px] text-slate-400">
                  Trạng thái xử lý
                </Text>
                <Text className="text-xs font-semibold text-slate-700 dark:text-app-fg-dark mt-0.5">
                  {actionTaken}
                </Text>
              </View>
            )}
          </View>
        )}

        {contentPreview && contentPreview !== reason ? (
          <View className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-app-border-dark p-3">
            <Text className="text-xs font-medium text-slate-500 dark:text-app-muted-fg-dark mb-1">
              Nội dung liên quan
            </Text>
            <Text
              numberOfLines={3}
              className="text-xs text-slate-600 dark:text-app-fg-muted-dark leading-4"
            >
              {contentPreview}
            </Text>
          </View>
        ) : null}
      </View>
    </AppModal>
  );
}
