import {
  useGroup,
  useGroupPosts,
  useCurrentUser,
  useCreatePostModal,
  type PostDTO,
} from '@repo/shared';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


import { toPostSnapshot } from '~/components/newfeeds/feed/feed-mappers';
import { FeedList } from '~/components/newfeeds/feed/feed-list';
import { GroupHeader } from '~/components/groups/group-header';
import { getTabBarContentPadding } from '~/components/navigation/tab-bar-layout';
import { useTabBarAutoHide } from '~/components/navigation/use-tab-bar-auto-hide';
import { PostCardFull } from '~/components/post/post-card-full';
import { AppHeader } from '~/components/ui/app-header';
import { AppLoadingBlock } from '~/components/ui/app-loading';
import { Image, TouchableOpacity, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

function GroupCreatePostEntry({ groupId }: { groupId: string }) {
  const open = useCreatePostModal((state) => state.open);
  const { data: currentUser } = useCurrentUser();

  return (
    <View className="rounded-[28px] bg-app-surface p-3 dark:bg-app-surface-dark sm:p-4">
      <View className="flex-row items-center gap-3">
        <View className="h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-app-surface-elevated dark:bg-app-surface-elevated-dark">
          {currentUser?.avatarUrl ? (
            <Image source={{ uri: currentUser.avatarUrl }} className="h-full w-full" />
          ) : (
            <Text className="text-sm font-semibold text-app-fg dark:text-app-fg-dark">
              {currentUser?.firstName?.trim().charAt(0).toUpperCase() || '?'}
            </Text>
          )}
        </View>
        <TouchableOpacity
          onPress={() => open(groupId)}
          className="min-h-11 flex-1 flex-row items-center rounded-full bg-app-surface-elevated px-4 py-2 dark:bg-app-surface-elevated-dark"
        >
          <Text className="text-app-muted-fg dark:text-app-muted-fg-dark">Bạn viết gì đi...</Text>
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Đăng ảnh trong nhóm"
          onPress={() => open(groupId)}
          className="h-11 w-11 items-center justify-center rounded-full bg-sky-50 dark:bg-sky-900/30"
        >
          <Ionicons name="images" size={20} color="#0ea5e9" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function GroupDetailScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const insets = useSafeAreaInsets();
  const { handleScroll } = useTabBarAutoHide();

  const { data: group, isLoading: isGroupLoading, isError: isGroupError } = useGroup(groupId ?? '');

  const {
    data,
    isLoading,
    isError,
    error,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    refetch,
    isRefetching,
  } = useGroupPosts(groupId ?? '');

  const posts = React.useMemo<PostDTO[]>(
    () => (data?.pages ?? []).flatMap((page) => page.data ?? []),
    [data?.pages],
  );

  if (isGroupLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-app-bg dark:bg-app-bg-dark">
        <AppLoadingBlock label="Đang tải nhóm" />
      </View>
    );
  }

  if (!group || isGroupError) {
    return (
      <View className="flex-1 items-center justify-center bg-app-bg px-6 dark:bg-app-bg-dark">
        <Text className="text-center text-sm text-app-muted-fg dark:text-app-muted-fg-dark">
          Không thể tải thông tin nhóm.
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-app-bg dark:bg-app-bg-dark">
      <FeedList
        items={posts}
        keyExtractor={(item) => item.id || (item as any).postId || (item as any)._id || ''}
        renderItem={({ item }) => <PostCardFull data={toPostSnapshot(item)} />}
        isLoading={isLoading}
        isError={isError}
        errorMessage={error instanceof Error ? error.message : undefined}
        isFetchingNextPage={isFetchingNextPage}
        hasNextPage={Boolean(hasNextPage)}
        onLoadMore={() => void fetchNextPage()}
        refreshing={isRefetching}
        onRefresh={() => void refetch()}
        onScroll={handleScroll}
        scrollEnabled
        listHeaderComponent={
          <View>
            <AppHeader title="Chi tiết nhóm" subtitle="Cập nhật thảo luận và hoạt động nhóm" variant="bordered" />
            <View className="gap-2.5 px-4 py-2.5">
              <GroupHeader group={group} />
              <GroupCreatePostEntry groupId={group.id} />
            </View>
          </View>
        }
        bodyHorizontalPadding={16}
        contentContainerStyle={{ paddingBottom: getTabBarContentPadding(insets.bottom) }}
        emptyText="Nhóm này chưa có bài viết nào."
        estimatedItemSize={420}
        getItemType={() => 'post'}
      />
    </View>
  );
}





