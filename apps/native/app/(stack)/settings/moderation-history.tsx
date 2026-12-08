import { useAuth } from '@clerk/expo';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheetModal, BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import {
  moderationService,
  TargetType,
  useUserModerationHistory,
  type ContentModerationDTO,
  type PostModerationAction,
} from '@repo/shared';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountTrustCard } from '~/components/settings/account-trust-card';
import { ModerationHistoryDetailSheet } from '~/components/settings/moderation-history-detail-sheet';
import { ModerationHistoryItem, targetLabels } from '~/components/settings/moderation-history-item';
import { AppHeader } from '~/components/ui/app-header';
import { AppBottomSheet } from '~/components/ui/app-bottom-sheet';
import { useAppTheme } from '~/providers/theme-provider';

const PAGE_SIZE = 20;
const EMPTY_ROWS: ContentModerationDTO[] = [];
const TARGET_OPTIONS = [
  { value: 'all', label: 'Tất cả' },
  ...[TargetType.POST, TargetType.COMMENT, TargetType.SHARE].map((value) => ({ value, label: targetLabels[value] })),
] as const;
const ACTION_OPTIONS = [
  { value: 'all', label: 'Tất cả' },
  { value: 'ALLOW', label: 'Cho phép' },
  { value: 'ALLOW_WITH_WARNING', label: 'Kèm cảnh báo' },
  { value: 'ALLOW_WITH_SUPPORT', label: 'Kèm hỗ trợ' },
  { value: 'HARD_BLOCK', label: 'Chặn hiển thị' },
] as const;

const actionTones = {
  ALLOW: 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950',
  ALLOW_WITH_WARNING: 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950',
  ALLOW_WITH_SUPPORT: 'border-violet-200 bg-violet-50 dark:border-violet-900 dark:bg-violet-950',
  HARD_BLOCK: 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950',
};
const neutralPill = 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900';

function FilterPill({ label, tone = neutralPill, onPress }: {
  label: string;
  tone?: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      className={`min-h-10 min-w-0 shrink flex-row items-center gap-1 rounded-full border px-2.5 ${tone}`}>
      <Text numberOfLines={1} className="min-w-0 shrink text-xs font-medium text-slate-700 dark:text-slate-200">{label}</Text>
      <Text className="text-xs text-slate-600 dark:text-slate-300" accessible={false}>▾</Text>
    </Pressable>
  );
}

function FilterOptions<T extends string>({ options, selected, onSelect }: {
  options: readonly { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
}) {
  return (
      <View className="gap-1">
        {options.map(({ value, label: optionLabel }) => {
          const active = value === selected;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(value)}
              className={`min-h-11 flex-row items-center justify-between rounded-lg px-3 ${active ? 'bg-sky-50 dark:bg-sky-950' : ''}`}
            >
                <Text className={`text-sm font-medium ${active ? 'text-sky-800 dark:text-sky-300' : 'text-slate-600 dark:text-slate-300'}`}>
                {optionLabel}
              </Text>
              {active ? <Text className="font-semibold text-sky-700 dark:text-sky-300">✓</Text> : null}
            </Pressable>
          );
        })}
      </View>
  );
}

export default function ModerationHistoryScreen() {
  const insets = useSafeAreaInsets();
  const { userId } = useAuth();
  const { resolvedTheme } = useAppTheme();
  const bottomSheetRef = useRef<BottomSheetModal>(null);
  const listRef = useRef<FlashListRef<ContentModerationDTO>>(null);
  const listHeadingOffset = useRef(0);
  const [detail, setDetail] = useState<{ id: string; appeal: boolean } | null>(null);
  const [page, setPage] = useState(1);
  const [openFilter, setOpenFilter] = useState<'target' | 'action' | null>(null);
  const [targetType, setTargetType] = useState<TargetType | 'all'>('all');
  const [action, setAction] = useState<PostModerationAction | 'all'>('all');
  const [jumpToBlocked, setJumpToBlocked] = useState(false);

  const moderationQuery = useUserModerationHistory({
    page,
    limit: PAGE_SIZE,
    targetType: targetType === 'all' ? undefined : targetType,
    action: action === 'all' ? undefined : action,
  });
  const trustQuery = useQuery({
    queryKey: ['my-moderation-trust-stats', userId],
    queryFn: moderationService.getMyTrustStats,
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
  const { refetch: refetchHistory } = moderationQuery;
  const { refetch: refetchTrust } = trustQuery;
  const loading = moderationQuery.isLoading || moderationQuery.isPlaceholderData;
  const total = moderationQuery.data?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = targetType !== 'all' || action !== 'all';
  const actionLabel = ACTION_OPTIONS.find((option) => option.value === action)?.label ?? 'Tất cả';
  const refreshing = moderationQuery.isRefetching || trustQuery.isRefetching;

  useEffect(() => {
    if (!loading && !moderationQuery.isError && page > lastPage) setPage(lastPage);
  }, [lastPage, loading, moderationQuery.isError, page]);

  useEffect(() => {
    if (detail) bottomSheetRef.current?.present();
  }, [detail]);

  const refresh = useCallback(() => {
    void Promise.all([refetchHistory(), ...(userId ? [refetchTrust()] : [])]);
  }, [refetchHistory, refetchTrust, userId]);

  const openDetail = useCallback((id: string, appeal: boolean) => setDetail({ id, appeal }), []);
  const renderItem = useCallback(({ item }: { item: ContentModerationDTO }) => (
    <ModerationHistoryItem item={item} onOpenDetail={openDetail} />
  ), [openDetail]);

  const goToList = useCallback(() => {
    listRef.current?.scrollToOffset({ offset: listHeadingOffset.current, animated: true });
  }, []);

  useEffect(() => {
    if (!jumpToBlocked || loading || action !== 'HARD_BLOCK' || page !== 1) return;
    const frame = requestAnimationFrame(() => {
      goToList();
      setJumpToBlocked(false);
    });
    return () => cancelAnimationFrame(frame);
  }, [action, goToList, jumpToBlocked, loading, page]);

  return (
    <BottomSheetModalProvider>
      <View className="flex-1 bg-app-bg dark:bg-app-bg-dark">
        <AppHeader
          title="Lịch sử kiểm duyệt"
          trailing={
            <Pressable accessibilityRole="button" accessibilityLabel="Làm mới"
              disabled={refreshing} onPress={refresh} className="size-11 items-center justify-center rounded-full">
              {refreshing ? <ActivityIndicator color="#0284c7" /> : (
                <Ionicons name="refresh-outline" size={20} color={resolvedTheme === 'dark' ? '#f8fafc' : '#0f172a'} />
              )}
            </Pressable>
          }
        />
        <FlashList
          ref={listRef}
          data={loading || moderationQuery.isError ? EMPTY_ROWS : moderationQuery.data?.data ?? EMPTY_ROWS}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 20 }}
          onRefresh={refresh}
          refreshing={refreshing && !loading}
          ListHeaderComponent={
            <View className="gap-2 py-2">
              <Text className="text-xs leading-[17px] text-slate-600 dark:text-slate-400">
                Theo dõi điểm uy tín tài khoản và lịch sử kiểm duyệt các nội dung bạn đã đăng tải trên Sentimeta.
              </Text>
              <AccountTrustCard
                stats={trustQuery.data}
                loading={trustQuery.isLoading}
                onShowBlocked={() => { setAction('HARD_BLOCK'); setPage(1); setJumpToBlocked(true); }}
              />
              <View className="flex-row items-center gap-1.5">
                <FilterPill label={`Loại: ${targetType === 'all' ? 'Tất cả' : targetLabels[targetType]}`} onPress={() => setOpenFilter('target')} />
                <FilterPill label={`Trạng thái: ${actionLabel}`} tone={action === 'all' ? neutralPill : actionTones[action]} onPress={() => setOpenFilter('action')} />
                {hasFilters ? (
                  <Pressable accessibilityRole="button" accessibilityLabel="Đặt lại bộ lọc"
                    className="size-10 shrink-0 items-center justify-center rounded-full" onPress={() => {
                      setTargetType('all');
                      setAction('all');
                      setJumpToBlocked(false);
                      setPage(1);
                    }}>
                    <Ionicons name="refresh-outline" size={18} color={resolvedTheme === 'dark' ? '#7dd3fc' : '#0369a1'} />
                  </Pressable>
                ) : null}
              </View>
              <View className="gap-1" onLayout={(event) => { listHeadingOffset.current = event.nativeEvent.layout.y; }}>
                <View className="flex-row flex-wrap items-center gap-2">
                  <Text accessibilityRole="header" className="text-base font-semibold text-slate-900 dark:text-slate-100">Danh sách bản ghi</Text>
                  {!loading && !moderationQuery.isError ? (
                    <Text className="rounded-full bg-cyan-50 px-2 py-1 text-xs font-medium text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300">{total} bản ghi</Text>
                  ) : null}
                </View>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View className="items-center gap-2 rounded-xl py-8">
              {loading ? <ActivityIndicator color="#0284c7" accessibilityLabel="Đang tải lịch sử kiểm duyệt" /> : (
                <Text className="text-sm text-slate-600 dark:text-slate-400">
                  {moderationQuery.isError ? 'Không thể tải lịch sử kiểm duyệt.' : 'Không có bản ghi phù hợp.'}
                </Text>
              )}
              {moderationQuery.isError ? (
                <Pressable accessibilityRole="button" onPress={refresh} className="min-h-11 justify-center px-3">
                  <Text className="text-sm font-semibold text-sky-700 dark:text-sky-300">Thử lại</Text>
                </Pressable>
              ) : null}
            </View>
          }
          ListFooterComponent={!loading && !moderationQuery.isError && lastPage > 1 ? (
            <View className="flex-row flex-wrap items-center justify-between gap-2 py-3">
              <Pressable accessibilityRole="button" disabled={page <= 1} onPress={() => { setPage(page - 1); goToList(); }}
                className="min-h-11 justify-center rounded-lg border border-slate-200 px-3 disabled:opacity-40 dark:border-slate-700">
                <Text className="text-sm font-medium text-sky-700 dark:text-sky-300">Trang trước</Text>
              </Pressable>
              <Text className="text-xs text-slate-500 dark:text-slate-400">Trang {page} / {lastPage}</Text>
              <Pressable accessibilityRole="button" disabled={page >= lastPage} onPress={() => { setPage(page + 1); goToList(); }}
                className="min-h-11 justify-center rounded-lg border border-slate-200 px-3 disabled:opacity-40 dark:border-slate-700">
                <Text className="text-sm font-medium text-sky-700 dark:text-sky-300">Trang sau</Text>
              </Pressable>
            </View>
          ) : null}
        />
        <AppBottomSheet visible={openFilter !== null} onClose={() => setOpenFilter(null)}
          title={openFilter === 'target' ? 'Loại nội dung' : 'Trạng thái xử lý'} titleClassName="text-lg">
          {openFilter === 'target' ? (
            <FilterOptions options={TARGET_OPTIONS} selected={targetType} onSelect={(value) => {
              setTargetType(value);
              setJumpToBlocked(false);
              setPage(1);
              setOpenFilter(null);
            }} />
          ) : (
            <FilterOptions options={ACTION_OPTIONS} selected={action} onSelect={(value) => {
              setAction(value);
              setJumpToBlocked(false);
              setPage(1);
              setOpenFilter(null);
            }} />
          )}
        </AppBottomSheet>
        <ModerationHistoryDetailSheet
          ref={bottomSheetRef}
          moderationId={detail?.id ?? null}
          focusAppeal={detail?.appeal}
          onClose={() => setDetail(null)}
        />
      </View>
    </BottomSheetModalProvider>
  );
}
