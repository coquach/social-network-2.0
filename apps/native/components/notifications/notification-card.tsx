import { Ionicons } from '@expo/vector-icons';
import {
  NotificationDTO,
  ResolvedNotificationDisplay,
  extractNotificationDetails,
  resolveNotificationDisplay,
} from '@repo/shared';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  NativeSyntheticEvent,
  Pressable,
  Text,
  TextLayoutEventData,
  View,
} from 'react-native';
import ReanimatedSwipeable, {
  SwipeDirection,
  SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { NotificationAvatar } from '~/components/notifications/notification-avatar';

const MESSAGE_FALLBACK_LENGTH = 90;
const TITLE_FALLBACK_LENGTH = 38;

interface NotificationCardProps {
  item: NotificationDTO;
  isExpanded: boolean;
  onPress: (
    item: NotificationDTO,
    display: ResolvedNotificationDisplay,
    canExpand: boolean,
  ) => void;
  onToggleExpand: (
    item: NotificationDTO,
    display: ResolvedNotificationDisplay,
    willExpand: boolean,
  ) => void;
  onRequestDelete: (item: NotificationDTO) => void;
}

export const NotificationCard = React.memo(function NotificationCard({
  item,
  isExpanded,
  onPress,
  onToggleExpand,
  onRequestDelete,
}: NotificationCardProps) {
  const display = useMemo(() => resolveNotificationDisplay(item), [item]);
  const details = useMemo(() => extractNotificationDetails(display), [display]);
  const swipeableRef = useRef<SwipeableMethods>(null);

  const [isTitleTruncated, setIsTitleTruncated] = useState(false);
  const [isMessageTruncated, setIsMessageTruncated] = useState(false);

  // Reset truncation and swipe state if this FlatList cell is recycled
  useEffect(() => {
    setIsTitleTruncated(false);
    setIsMessageTruncated(false);
    swipeableRef.current?.reset();
  }, [item._id]);

  const hasLongTitle = display.displayTitle.length > TITLE_FALLBACK_LENGTH;
  const hasLongMessage =
    display.displayMessage.length > MESSAGE_FALLBACK_LENGTH ||
    display.displayMessage.split('\n').length > 2;

  const canExpand =
    isTitleTruncated ||
    isMessageTruncated ||
    hasLongTitle ||
    hasLongMessage ||
    details.hasExtraDetails;

  const handleTitleLayout = useCallback(
    (e: NativeSyntheticEvent<TextLayoutEventData>) => {
      if (!isTitleTruncated && e.nativeEvent.lines.length > 1) {
        setIsTitleTruncated(true);
      }
    },
    [isTitleTruncated],
  );

  const handleMessageLayout = useCallback(
    (e: NativeSyntheticEvent<TextLayoutEventData>) => {
      if (!isMessageTruncated && e.nativeEvent.lines.length > 2) {
        setIsMessageTruncated(true);
      }
    },
    [isMessageTruncated],
  );

  const triggerDelete = useCallback(() => {
    swipeableRef.current?.close();
    onRequestDelete(item);
  }, [item, onRequestDelete]);

  const renderRightActions = useCallback(
    () => (
      <Pressable
        onPress={triggerDelete}
        className="w-20 bg-rose-500 items-center justify-center gap-1"
        accessibilityRole="button"
        accessibilityLabel="Xóa thông báo"
      >
        <Ionicons name="trash-outline" size={20} color="#ffffff" />
        <Text className="text-xs font-semibold text-white">Xóa</Text>
      </Pressable>
    ),
    [triggerDelete],
  );

  return (
    <ReanimatedSwipeable
      ref={swipeableRef}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={renderRightActions}
      onSwipeableOpen={(direction) => {
        if (direction === SwipeDirection.LEFT) {
          triggerDelete();
        }
      }}
    >
      <View className="bg-white dark:bg-app-bg-dark">
        <Pressable
          onPress={() => onPress(item, display, canExpand)}
          className={`px-4 py-3.5 border-b border-slate-100 dark:border-app-border-dark flex-row items-start ${
            display.isUnread ? 'bg-sky-50/60 dark:bg-sky-500/10' : ''
          }`}
        >
        <NotificationAvatar display={display} />

        <View className="flex-1 min-w-0">
          <View className="flex-row items-start justify-between gap-2">
            <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
              <Text
                numberOfLines={isExpanded ? undefined : 1}
                onTextLayout={handleTitleLayout}
                className="text-sm font-semibold text-slate-900 dark:text-app-fg-dark shrink"
              >
                {display.displayTitle}
              </Text>
              {display.isUnread && (
                <View className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
              )}
            </View>

            <Text className="text-[11px] text-slate-400 shrink-0 mt-0.5">
              {display.relativeTime}
            </Text>
          </View>

          {display.displayMessage ? (
            <Text
              numberOfLines={isExpanded ? undefined : 2}
              onTextLayout={handleMessageLayout}
              className="text-[13px] text-slate-600 dark:text-app-fg-muted-dark leading-5 mt-1"
            >
              {display.displayMessage}
            </Text>
          ) : null}

          {isExpanded && details.hasExtraDetails ? (
            <View className="mt-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-app-border-dark p-3 gap-2">
              {details.extraReason ? (
                <View>
                  <Text className="text-[11px] font-semibold text-slate-500 dark:text-app-muted-fg-dark mb-0.5">
                    Chi tiết
                  </Text>
                  <Text className="text-xs text-slate-700 dark:text-app-fg-dark leading-4">
                    {details.extraReason}
                  </Text>
                </View>
              ) : null}

              {details.contentPreview ? (
                <View>
                  <Text className="text-[11px] font-semibold text-slate-500 dark:text-app-muted-fg-dark mb-0.5">
                    Nội dung liên quan
                  </Text>
                  <Text className="text-xs text-slate-600 dark:text-app-fg-muted-dark leading-4">
                    {details.contentPreview}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {canExpand ? (
            <Pressable
              hitSlop={8}
              onPress={(e) => {
                e.stopPropagation();
                onToggleExpand(item, display, !isExpanded);
              }}
              className="flex-row items-center gap-0.5 self-start mt-1.5 py-0.5"
              accessibilityRole="button"
              accessibilityLabel={
                isExpanded ? 'Thu gọn thông báo' : 'Xem thêm nội dung thông báo'
              }
            >
              <Text className="text-xs font-medium text-sky-600 dark:text-sky-400">
                {isExpanded ? 'Thu gọn' : 'Xem thêm'}
              </Text>
              <Ionicons
                name={isExpanded ? 'chevron-up' : 'chevron-down'}
                size={13}
                color="#0284c7"
              />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          hitSlop={8}
          onPress={(e) => {
            e.stopPropagation();
            triggerDelete();
          }}
          className="ml-2 p-1.5 rounded-lg active:bg-rose-50 dark:active:bg-rose-500/15"
          accessibilityRole="button"
          accessibilityLabel="Xóa thông báo"
        >
          <Ionicons name="trash-outline" size={16} color="#94a3b8" />
        </Pressable>
      </Pressable>
      </View>
    </ReanimatedSwipeable>
  );
});
