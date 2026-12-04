import { Ionicons } from '@expo/vector-icons';
import {
  NotificationDTO,
  extractProactiveCheckinContext,
  getNotificationRoute,
  resolveNotificationDisplay,
  useAssistantStore,
  useDeleteNotification,
  useMarkAllNotificationsAsRead,
  useMarkNotificationAsRead,
  useNotifications,
  useUnreadCount,
} from '@repo/shared';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { NotificationAvatar } from '~/components/notifications/notification-avatar';
import { NotificationModerationModal } from '~/components/notifications/notification-moderation-modal';
import {
  AppBackButton,
  AppHeader,
  AppHeaderIconButton,
} from '~/components/ui/app-header';
import { AppScreen } from '~/components/ui/app-screen';

type NotificationFilterKey =
  | 'all'
  | 'unread'
  | 'moderation'
  | 'wellness'
  | 'interaction';

interface FilterTab {
  key: NotificationFilterKey;
  label: string;
  params: { isRead?: boolean; category?: string };
}

const FILTER_TABS: FilterTab[] = [
  { key: 'all', label: 'Tất cả', params: {} },
  { key: 'unread', label: 'Chưa đọc', params: { isRead: false } },
  { key: 'moderation', label: 'Kiểm duyệt', params: { category: 'MODERATION' } },
  {
    key: 'wellness',
    label: 'Hỗ trợ & Sức khỏe',
    params: { category: 'WELLNESS' },
  },
  {
    key: 'interaction',
    label: 'Tương tác',
    params: { category: 'INTERACTION' },
  },
];

function NotificationRowSkeleton() {
  return (
    <View className="flex-row items-start px-4 py-3.5 border-b border-slate-100 dark:border-app-border-dark bg-white dark:bg-app-bg-dark">
      <View className="w-11 h-11 rounded-xl bg-slate-200/80 dark:bg-slate-800 mr-3" />
      <View className="flex-1 gap-2">
        <View className="flex-row justify-between items-center">
          <View className="h-3.5 w-36 rounded bg-slate-200/80 dark:bg-slate-800" />
          <View className="h-3 w-16 rounded bg-slate-100 dark:bg-slate-800/70" />
        </View>
        <View className="h-3 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
        <View className="h-3 w-3/4 rounded bg-slate-100 dark:bg-slate-800/70" />
      </View>
    </View>
  );
}

export default function NotificationsScreen() {
  const router = useRouter();
  const [activeFilter, setActiveFilter] =
    useState<NotificationFilterKey>('all');
  const [moderationNotif, setModerationNotif] =
    useState<NotificationDTO | null>(null);

  const currentTab =
    FILTER_TABS.find((t) => t.key === activeFilter) ?? FILTER_TABS[0];

  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    isRefetching,
  } = useNotifications({
    ...currentTab.params,
    limit: 20,
  });

  const { data: unreadCount } = useUnreadCount();
  const { mutate: markAllRead, isPending: isMarkingAll } =
    useMarkAllNotificationsAsRead();
  const { mutate: markAsRead } = useMarkNotificationAsRead();
  const { mutate: deleteNotif } = useDeleteNotification();
  const openWithProactiveContext = useAssistantStore(
    (s) => s.openWithProactiveContext,
  );

  const notifications = data?.pages.flatMap((page) => page.data) ?? [];
  const unread = unreadCount ?? 0;

  const handlePressItem = (item: NotificationDTO) => {
    const display = resolveNotificationDisplay(item);
    if (display.isUnread) {
      markAsRead(item._id);
    }

    if (display.isContentBlocked) {
      setModerationNotif(item);
      return;
    }

    const proactiveCtx = extractProactiveCheckinContext(item);
    if (proactiveCtx) {
      openWithProactiveContext(proactiveCtx);
      return;
    }

    const route = getNotificationRoute(item, 'native');
    if (
      route &&
      route !== '/notifications' &&
      route !== '/(stack)/notifications'
    ) {
      router.push(route as never);
    }
  };

  const renderItem = ({ item }: { item: NotificationDTO }) => {
    const display = resolveNotificationDisplay(item);

    return (
      <Pressable
        onPress={() => handlePressItem(item)}
        className={`px-4 py-3.5 border-b border-slate-100 dark:border-app-border-dark flex-row items-start ${
          display.isUnread
            ? 'bg-sky-50/60 dark:bg-sky-500/10'
            : 'bg-white dark:bg-app-bg-dark'
        }`}
      >
        <NotificationAvatar display={display} />

        <View className="flex-1 min-w-0">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
              <Text
                numberOfLines={1}
                className="text-sm font-semibold text-slate-900 dark:text-app-fg-dark shrink"
              >
                {display.displayTitle}
              </Text>
              {display.isUnread && (
                <View className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
              )}
            </View>

            <Text className="text-[11px] text-slate-400 shrink-0">
              {display.relativeTime}
            </Text>
          </View>

          {display.displayMessage ? (
            <Text className="text-[13px] text-slate-600 dark:text-app-fg-muted-dark leading-5 mt-1">
              {display.displayMessage}
            </Text>
          ) : null}
        </View>

        <Pressable
          hitSlop={8}
          onPress={(e) => {
            e.stopPropagation();
            deleteNotif(item._id);
          }}
          className="ml-2 p-1.5 rounded-lg active:bg-rose-50 dark:active:bg-rose-500/15"
          accessibilityLabel="Xóa thông báo"
        >
          <Ionicons name="trash-outline" size={16} color="#94a3b8" />
        </Pressable>
      </Pressable>
    );
  };

  return (
    <AppScreen className="px-0 py-0">
      <View className="flex-1 bg-slate-50 dark:bg-app-bg-dark">
        <AppHeader
          leading={<AppBackButton />}
          trailing={
            <AppHeaderIconButton
              icon="settings-outline"
              variant="ghost"
              onPress={() => router.push('/(stack)/settings/notification-settings' as never)}
            />
          }
          contentClassName="items-center justify-center"
        >
          <View className="flex-row items-center justify-center gap-2">
            <Text className="text-center text-[20px] font-extrabold tracking-tight text-slate-900 dark:text-app-fg-dark">
              Thông báo
            </Text>
            {unread > 0 && (
              <View className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-500/20">
                <Text className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                  {unread > 99 ? '99+' : unread}
                </Text>
              </View>
            )}
          </View>
        </AppHeader>

        {/* Filter Tabs & Mark All Read */}
        <View className="bg-white dark:bg-app-bg-dark border-b border-slate-100 dark:border-app-border-dark pt-2 pb-2.5">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
          >
            {FILTER_TABS.map((tab) => {
              const isActive = tab.key === activeFilter;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setActiveFilter(tab.key)}
                  className={`px-3.5 py-1.5 rounded-full border ${
                    isActive
                      ? 'bg-sky-500 border-sky-500'
                      : 'bg-white dark:bg-app-surface-dark border-slate-200 dark:border-app-border-dark'
                  }`}
                >
                  <Text
                    className={`text-xs font-medium ${
                      isActive
                        ? 'text-white font-semibold'
                        : 'text-slate-600 dark:text-app-fg-muted-dark'
                    }`}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {unread > 0 && (
            <View className="flex-row justify-end px-4 mt-2">
              <Pressable
                onPress={() => markAllRead()}
                disabled={isMarkingAll}
                className="flex-row items-center gap-1 py-0.5"
              >
                <Ionicons name="checkmark-done" size={15} color="#0284c7" />
                <Text className="text-xs font-medium text-sky-600 dark:text-sky-400">
                  Đánh dấu tất cả đã đọc
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* List */}
        <View className="flex-1">
          {isLoading ? (
            <View>
              {Array.from({ length: 6 }).map((_, idx) => (
                <NotificationRowSkeleton key={idx} />
              ))}
            </View>
          ) : notifications.length === 0 ? (
            <View className="flex-1 items-center justify-center p-8">
              <View className="w-16 h-16 rounded-full bg-sky-50 dark:bg-sky-500/15 items-center justify-center mb-4">
                <Ionicons
                  name="notifications-outline"
                  size={30}
                  color="#38bdf8"
                />
              </View>
              <Text className="text-base font-semibold text-slate-800 dark:text-app-fg-dark text-center">
                {activeFilter === 'all'
                  ? 'Chưa có thông báo nào'
                  : `Không có thông báo trong mục "${currentTab.label}"`}
              </Text>
              <Text className="text-sm text-slate-500 dark:text-app-muted-fg-dark text-center mt-1.5">
                Các hoạt động mới, tương tác và cập nhật từ Sentimeta sẽ xuất hiện ở đây.
              </Text>
            </View>
          ) : (
            <FlatList
              showsVerticalScrollIndicator={false}
              data={notifications}
              renderItem={renderItem}
              keyExtractor={(item) => item._id}
              onEndReached={() => {
                if (hasNextPage && !isFetchingNextPage) {
                  fetchNextPage();
                }
              }}
              onEndReachedThreshold={0.5}
              refreshing={isRefetching}
              onRefresh={refetch}
              ListFooterComponent={
                isFetchingNextPage ? (
                  <View className="py-4">
                    <ActivityIndicator size="small" color="#0ea5e9" />
                  </View>
                ) : null
              }
            />
          )}
        </View>
      </View>

      <NotificationModerationModal
        notif={moderationNotif}
        visible={Boolean(moderationNotif)}
        onClose={() => setModerationNotif(null)}
      />
    </AppScreen>
  );
}
