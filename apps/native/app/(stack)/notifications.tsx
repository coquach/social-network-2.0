import { Ionicons } from '@expo/vector-icons';
import {
  NotificationDTO,
  ResolvedNotificationDisplay,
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
import { useToast } from 'heroui-native/toast';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { NotificationCard } from '~/components/notifications/notification-card';
import { PrimaryButton, SecondaryButton } from '~/components/ui/app-button';
import {
  AppBackButton,
  AppHeader,
  AppHeaderIconButton,
} from '~/components/ui/app-header';
import { AppModal } from '~/components/ui/app-modal';
import { AppScreen } from '~/components/ui/app-screen';
import { AppToast } from '~/components/ui/app-toast';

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
  const { toast } = useToast();
  const [activeFilter, setActiveFilter] =
    useState<NotificationFilterKey>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [pendingDeleteNotif, setPendingDeleteNotif] =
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
  const { mutate: deleteNotif, isPending: isDeleting } =
    useDeleteNotification();
  const openWithProactiveContext = useAssistantStore(
    (s) => s.openWithProactiveContext,
  );

  const notifications = useMemo(
    () => data?.pages.flatMap((page) => page.data) ?? [],
    [data],
  );
  const unread = unreadCount ?? 0;

  const toggleExpandedId = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleToggleExpand = useCallback(
    (
      item: NotificationDTO,
      display: ResolvedNotificationDisplay,
      willExpand: boolean,
    ) => {
      if (willExpand && display.isUnread) {
        markAsRead(item._id);
      }
      toggleExpandedId(item._id);
    },
    [markAsRead, toggleExpandedId],
  );

  const handlePressItem = useCallback(
    (
      item: NotificationDTO,
      display: ResolvedNotificationDisplay,
      canExpand: boolean,
    ) => {
      if (display.isUnread) {
        markAsRead(item._id);
      }

      if (display.isContentBlocked) {
        if (canExpand) {
          toggleExpandedId(item._id);
        }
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
        return;
      }

      if (canExpand) {
        toggleExpandedId(item._id);
      }
    },
    [markAsRead, openWithProactiveContext, router, toggleExpandedId],
  );

  const handleRequestDelete = useCallback((item: NotificationDTO) => {
    setPendingDeleteNotif(item);
  }, []);

  const handleConfirmDelete = useCallback(() => {
    if (!pendingDeleteNotif) return;
    const targetId = pendingDeleteNotif._id;
    deleteNotif(targetId, {
      onSuccess: () => {
        setExpandedIds((prev) => {
          if (!prev.has(targetId)) return prev;
          const next = new Set(prev);
          next.delete(targetId);
          return next;
        });
        setPendingDeleteNotif(null);
      },
      onError: () => {
        setPendingDeleteNotif(null);
        toast.show({
          duration: 3000,
          component: (toastProps) => (
            <AppToast
              toast={{
                title: 'Không thể xóa thông báo',
                message: 'Vui lòng thử lại sau.',
                variant: 'error',
              }}
              toastProps={toastProps}
            />
          ),
        });
      },
    });
  }, [deleteNotif, pendingDeleteNotif, toast]);

  const renderItem = useCallback(
    ({ item }: { item: NotificationDTO }) => (
      <NotificationCard
        item={item}
        isExpanded={expandedIds.has(item._id)}
        onPress={handlePressItem}
        onToggleExpand={handleToggleExpand}
        onRequestDelete={handleRequestDelete}
      />
    ),
    [expandedIds, handlePressItem, handleRequestDelete, handleToggleExpand],
  );

  const pendingDeleteDisplay = pendingDeleteNotif
    ? resolveNotificationDisplay(pendingDeleteNotif)
    : null;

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
              extraData={expandedIds}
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

      <AppModal
        visible={Boolean(pendingDeleteNotif)}
        onClose={() => {
          if (!isDeleting) {
            setPendingDeleteNotif(null);
          }
        }}
        dismissible={!isDeleting}
        variant="danger"
        title="Xóa thông báo"
        description="Bạn có chắc muốn xóa thông báo này? Hành động này không thể hoàn tác."
        footer={
          <View className="flex-row gap-3">
            <SecondaryButton
              label="Hủy"
              onPress={() => setPendingDeleteNotif(null)}
              disabled={isDeleting}
              className="flex-1"
            />
            <PrimaryButton
              label="Xóa"
              onPress={handleConfirmDelete}
              loading={isDeleting}
              className="flex-1 bg-rose-600 dark:bg-rose-600"
            />
          </View>
        }
      >
        {pendingDeleteDisplay ? (
          <View className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-app-border-dark p-3">
            <Text
              numberOfLines={1}
              className="text-sm font-semibold text-slate-900 dark:text-app-fg-dark"
            >
              {pendingDeleteDisplay.displayTitle}
            </Text>
            {pendingDeleteDisplay.displayMessage ? (
              <Text
                numberOfLines={2}
                className="text-xs text-slate-600 dark:text-app-fg-muted-dark leading-4 mt-1"
              >
                {pendingDeleteDisplay.displayMessage}
              </Text>
            ) : null}
          </View>
        ) : null}
      </AppModal>
    </AppScreen>
  );
}
