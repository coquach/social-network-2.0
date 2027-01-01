import {
  MediaType,
  useFriendUsers,
  useCurrentUser,
  useMyPosts,
  useMyShares,
  useUpdateProfile,
  type NativeUploadFileDescriptor,
  type PostDTO,
  type PostSnapshotDTO,
  type SharePostSnapshotDTO,
  type UploadableFile,
  type UserSnapshotDTO,
  toPostSnapshot,
  formatAbsoluteTime,
} from '@repo/shared';
import { useRouter } from 'expo-router';
import { useToast } from 'heroui-native/toast';
import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


import { getTabBarContentPadding } from '~/components/navigation/tab-bar-layout';
import { PostCardFull } from '~/components/post/post-card-full';
import { SharePost } from '~/components/post/share-post';
import { ProfileCover } from '~/components/profile/profile-cover';
import {
  ProfileEditModal,
  type ProfileEditFormValues,
} from '~/components/profile/profile-edit-modal';
import { AppCard } from '~/components/ui/app-card';
import { AppToast } from '~/components/ui/app-toast';
import { FeedList } from '~/components/newfeeds/feed/feed-list';

const DEFAULT_AVATAR = Image.resolveAssetSource(
  require('~/assets/images/placeholder.png'),
).uri;
const DEFAULT_COVER = Image.resolveAssetSource(
  require('~/assets/images/placeholder-bg.png'),
).uri;
const DEFAULT_BIO = 'Chưa cập nhật tiểu sử.';

type ProfileFeedItem =
  | { type: 'post'; data: PostSnapshotDTO }
  | { type: 'share'; data: SharePostSnapshotDTO };

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { toast } = useToast();

  const {
    data: currentUser,
    isLoading: isCurrentUserLoading,
    isError: isCurrentUserError,
    error: currentUserError,
    refetch: refetchCurrentUser,
  } = useCurrentUser();
  const updateProfile = useUpdateProfile();

  const {
    data: friendsData,
    isLoading: isFriendsLoading,
    isError: isFriendsError,
  } = useFriendUsers(currentUser?.id ?? '', { limit: 6 });

  const [activePostTab, setActivePostTab] = React.useState<'posts' | 'shares'>(
    'posts',
  );
  const [isEditModalOpen, setIsEditModalOpen] = React.useState(false);

  const {
    data: myPostsData,
    isLoading: isMyPostsLoading,
    isError: isMyPostsError,
    error: myPostsError,
    fetchNextPage: fetchNextPosts,
    hasNextPage: hasNextPosts,
    isFetchingNextPage: isFetchingNextPosts,
    refetch: refetchMyPosts,
    isRefetching: isRefetchingMyPosts,
  } = useMyPosts();

  const {
    data: mySharesData,
    isLoading: isMySharesLoading,
    isError: isMySharesError,
    error: mySharesError,
    fetchNextPage: fetchNextShares,
    hasNextPage: hasNextShares,
    isFetchingNextPage: isFetchingNextShares,
    refetch: refetchMyShares,
    isRefetching: isRefetchingMyShares,
  } = useMyShares();

  const displayName = React.useMemo(() => {
    const first = currentUser?.firstName?.trim() ?? '';
    const last = currentUser?.lastName?.trim() ?? '';
    return [first, last].filter(Boolean).join(' ') || 'Người dùng';
  }, [currentUser?.firstName, currentUser?.lastName]);

  const profileAvatar = currentUser?.avatarUrl || DEFAULT_AVATAR;
  const coverImage =
    currentUser?.coverImage?.url || currentUser?.coverImageUrl;
  const bioText = currentUser?.bio?.trim() || DEFAULT_BIO;

  const userSnapshot = React.useMemo<UserSnapshotDTO | undefined>(() => {
    if (!currentUser) return undefined;
    return {
      id: currentUser.id,
      firstName: currentUser.firstName,
      lastName: currentUser.lastName,
      avatarUrl: currentUser.avatarUrl,
    };
  }, [
    currentUser?.id,
    currentUser?.firstName,
    currentUser?.lastName,
    currentUser?.avatarUrl,
  ]);

  const myPostItems = React.useMemo(
    () => (myPostsData?.pages ?? []).flatMap((page) => page.data),
    [myPostsData?.pages],
  );

  const myShareItems = React.useMemo(
    () => (mySharesData?.pages ?? []).flatMap((page) => page.data),
    [mySharesData?.pages],
  );

  const friendItems = React.useMemo(() => {
    const friends = (friendsData?.pages ?? []).flatMap((page) => page.data);
    return friends.slice(0, 3).map((friend) => ({
      id: friend.id,
      name:
        [friend.firstName, friend.lastName].filter(Boolean).join(' ') ||
        'Người dùng',
      avatar: friend.avatarUrl || DEFAULT_AVATAR,
    }));
  }, [friendsData?.pages]);



  const showToast = React.useCallback(
    (title: string, message: string, variant: 'success' | 'error') => {
      toast.show({
        duration: 2200,
        component: (toastProps) => (
          <AppToast
            toast={{ title, message, variant }}
            toastProps={toastProps}
          />
        ),
      });
    },
    [toast],
  );

  const toUploadableImage = React.useCallback(
    (
      file: NativeUploadFileDescriptor | null,
    ): UploadableFile<NativeUploadFileDescriptor> | undefined => {
      if (!file) {
        return undefined;
      }

      return {
        file,
        type: MediaType.IMAGE,
        previewUri: file.uri,
      };
    },
    [],
  );

  const handleSaveProfile = React.useCallback(
    async (values: ProfileEditFormValues) => {
      await updateProfile.mutateAsync({
        firstName: values.firstName,
        lastName: values.lastName,
        bio: values.bio,
        location: values.location,
        jobTitle: values.jobTitle,
        company: values.company,
        school: values.school,
        interests: values.interests,
        uploadAvatar: toUploadableImage(values.avatarFile),
        uploadCover: toUploadableImage(values.coverFile),
      });

      setIsEditModalOpen(false);
      showToast(
        'Cập nhật hồ sơ thành công',
        'Thông tin của bạn đã được lưu.',
        'success',
      );
    },
    [showToast, toUploadableImage, updateProfile],
  );

  React.useEffect(() => {
    if (!updateProfile.error) {
      return;
    }

    showToast('Cập nhật thất bại', updateProfile.error.message, 'error');
  }, [showToast, updateProfile.error]);

  const feedItems = React.useMemo<ProfileFeedItem[]>(() => {
    if (activePostTab === 'posts') {
      return myPostItems.map((post) => ({
        type: 'post' as const,
        data: toPostSnapshot(post),
      }));
    }

    return myShareItems.map((share) => ({
      type: 'share' as const,
      data: share,
    }));
  }, [activePostTab, myPostItems, myShareItems]);

  const isLoading =
    activePostTab === 'posts' ? isMyPostsLoading : isMySharesLoading;
  const isError = activePostTab === 'posts' ? isMyPostsError : isMySharesError;
  const errorMessage = React.useMemo(() => {
    const error = activePostTab === 'posts' ? myPostsError : mySharesError;
    return error instanceof Error ? error.message : undefined;
  }, [activePostTab, myPostsError, mySharesError]);

  const hasNextPage =
    activePostTab === 'posts' ? Boolean(hasNextPosts) : Boolean(hasNextShares);
  const isFetchingNextPage =
    activePostTab === 'posts' ? isFetchingNextPosts : isFetchingNextShares;
  const refreshing =
    activePostTab === 'posts' ? isRefetchingMyPosts : isRefetchingMyShares;

  const handleRefresh = React.useCallback(async () => {
    await refetchCurrentUser();
    if (activePostTab === 'posts') {
      await refetchMyPosts({
        refetchPage: (_page: unknown, index: number) => index === 0,
      } as never);
      return;
    }

    await refetchMyShares({
      refetchPage: (_page: unknown, index: number) => index === 0,
    } as never);
  }, [activePostTab, refetchCurrentUser, refetchMyPosts, refetchMyShares]);

  const handleLoadMore = React.useCallback(() => {
    if (activePostTab === 'posts') {
      void fetchNextPosts();
      return;
    }

    void fetchNextShares();
  }, [activePostTab, fetchNextPosts, fetchNextShares]);

  const renderItem = React.useCallback(
    ({ item }: { item: ProfileFeedItem }) => {
      if (item.type === 'post') {
        return <PostCardFull data={item.data} author={userSnapshot} />;
      }

      return <SharePost data={item.data} author={userSnapshot} />;
    },
    [userSnapshot],
  );

  const getItemType = React.useCallback(
    (item: ProfileFeedItem) => item.type,
    [],
  );

  const handleRefreshPress = React.useCallback(() => {
    void handleRefresh();
  }, [handleRefresh]);

  const feedContentContainerStyle = React.useMemo(
    () => ({
      paddingBottom: getTabBarContentPadding(insets.bottom),
      paddingHorizontal: 0,
      paddingTop: insets.top + 8,
    }),
    [insets.bottom, insets.top],
  );

  const keyExtractor = React.useCallback((item: ProfileFeedItem) => {
    if (item.type === 'post') {
      const post = item.data as PostDTO | PostSnapshotDTO;
      const postId = 'postId' in post ? post.postId : post.id;
      return `post-${postId}`;
    }

    return `share-${item.data.shareId}`;
  }, []);

  const header = React.useMemo(
    () => (
      <View>
        <ProfileCover uri={coverImage} />

        <View className="px-4">
          <View className="-mt-14">
            <View className="h-28 w-28 rounded-full border-4 border-app-bg bg-app-bg p-1 dark:border-app-bg-dark dark:bg-app-bg-dark">
              <Image
                source={{ uri: profileAvatar }}
                className="h-full w-full rounded-full"
                resizeMode="cover"
              />
            </View>
          </View>

          <Text className="mt-3 text-[28px] font-extrabold tracking-tight text-app-fg dark:text-app-fg-dark">
            {displayName}
          </Text>
          <Text className="mt-1 text-[14px] leading-6 text-app-muted-fg dark:text-app-muted-fg-dark">
            {bioText}
          </Text>

          <View className="mt-4 flex-row items-center gap-6">
            <View className="flex-row items-center gap-1.5">
              <Text className="text-[15px] font-bold text-app-fg dark:text-app-fg-dark">
                {currentUser?.postCount ?? 0}
              </Text>
              <Text className="text-[15px] text-app-muted-fg dark:text-app-muted-fg-dark">
                bài viết
              </Text>
            </View>
            <View className="flex-row items-center gap-1.5">
              <Text className="text-[15px] font-bold text-app-fg dark:text-app-fg-dark">
                {currentUser?.friendCount ?? 0}
              </Text>
              <Text className="text-[15px] text-app-muted-fg dark:text-app-muted-fg-dark">
                bạn bè
              </Text>
            </View>
          </View>

          <View className="mt-4 flex-row gap-2">
            <Pressable
              testID="profile-edit-button"
              onPress={() => setIsEditModalOpen(true)}
              className="h-11 flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-app-primary active:opacity-85 dark:bg-app-primary-dark"
            >
              <Ionicons name="create-outline" size={18} color="#ffffff" />
              <Text className="text-[15px] font-semibold text-white">
                Chỉnh sửa hồ sơ
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/(stack)/settings')}
              className="h-11 w-11 items-center justify-center rounded-xl bg-app-surface-elevated active:opacity-85 dark:bg-app-surface-elevated-dark"
            >
              <Ionicons name="settings-outline" size={18} color="#334155" />
            </Pressable>
          </View>

          {/* Intro Section */}
          <View className="mt-5">
            <AppCard className="gap-4 rounded-3xl p-5">
              <Text className="text-[18px] font-bold text-app-fg dark:text-app-fg-dark">
                Giới thiệu
              </Text>

              <View className="gap-3">
                {currentUser?.jobTitle || currentUser?.company ? (
                  <View className="flex-row items-center gap-3">
                    <Ionicons name="briefcase-outline" size={22} color="#64748b" />
                    <Text className="flex-1 text-[15px] text-app-fg dark:text-app-fg-dark leading-5">
                      {currentUser?.jobTitle ? `Làm ${currentUser.jobTitle} tại ` : 'Làm việc tại '}
                      <Text className="font-bold">{currentUser?.company || 'Công ty'}</Text>
                    </Text>
                  </View>
                ) : null}

                {currentUser?.school ? (
                  <View className="flex-row items-center gap-3">
                    <Ionicons name="school-outline" size={22} color="#64748b" />
                    <Text className="flex-1 text-[15px] text-app-fg dark:text-app-fg-dark leading-5">
                      Từng học tại <Text className="font-bold">{currentUser.school}</Text>
                    </Text>
                  </View>
                ) : null}

                {currentUser?.location ? (
                  <View className="flex-row items-center gap-3">
                    <Ionicons name="location-outline" size={22} color="#64748b" />
                    <Text className="flex-1 text-[15px] text-app-fg dark:text-app-fg-dark leading-5">
                      Sống tại <Text className="font-bold">{currentUser.location}</Text>
                    </Text>
                  </View>
                ) : null}

                {currentUser?.createdAt ? (
                  <View className="flex-row items-center gap-3">
                    <Ionicons name="time-outline" size={22} color="#64748b" />
                    <Text className="flex-1 text-[15px] text-app-fg dark:text-app-fg-dark leading-5">
                      Tham gia vào <Text className="font-bold">{formatAbsoluteTime(currentUser.createdAt, "'tháng' MM 'năm' yyyy")}</Text>
                    </Text>
                  </View>
                ) : null}
              </View>

              {currentUser?.interests && currentUser.interests.length > 0 ? (
                <View className="mt-1 flex-row flex-wrap gap-2">
                  {currentUser.interests.map((interest, idx) => (
                    <View key={idx} className="rounded-full bg-app-surface-elevated px-3 py-1.5 dark:bg-app-surface-elevated-dark border border-app-border dark:border-app-border-dark">
                      <Text className="text-[13px] font-medium text-app-fg dark:text-app-fg-dark">
                        {interest}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </AppCard>
          </View>

          <View className="mt-4">
            <AppCard className="gap-3 rounded-3xl p-4">
              <View className="flex-row items-center justify-between">
                <View>
                  <Text className="text-[18px] font-bold text-app-fg dark:text-app-fg-dark">
                    Bạn bè
                  </Text>
                  {typeof currentUser?.friendCount === 'number' ? (
                    <Text className="mt-0.5 text-[12px] text-app-muted-fg dark:text-app-muted-fg-dark">
                      {currentUser.friendCount} người bạn
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  onPress={() => router.push('/(stack)/friends')}
                  className="rounded-full px-2 py-1 active:opacity-70"
                >
                  <Text className="text-[14px] font-semibold text-app-primary dark:text-app-primary-dark">
                    Xem tất cả
                  </Text>
                </Pressable>
              </View>

              {isFriendsLoading ? (
                <View className="py-3">
                  <ActivityIndicator size="small" color="#0ea5e9" />
                </View>
              ) : isFriendsError ? (
                <Text className="text-sm text-app-muted-fg dark:text-app-muted-fg-dark">
                  Không tải được danh sách bạn bè.
                </Text>
              ) : friendItems.length === 0 ? (
                <Text className="text-sm text-app-muted-fg dark:text-app-muted-fg-dark">
                  Chưa có bạn bè hiển thị.
                </Text>
              ) : (
                <View className="flex-row justify-between">
                  {friendItems.map((friend) => (
                    <View key={friend.id} className="w-[31.8%]">
                      <Image
                        source={{ uri: friend.avatar }}
                        className="aspect-square w-full rounded-xl"
                        resizeMode="cover"
                      />
                      <Text
                        numberOfLines={1}
                        className="mt-2 text-center text-[12px] text-app-fg dark:text-app-fg-dark"
                      >
                        {friend.name}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </AppCard>
          </View>

          {/* <View className="mt-4">
            <AppCard className="gap-3 rounded-3xl p-4">
              <View className="flex-row items-center justify-between">
                <Text className="text-[18px] font-bold text-app-fg dark:text-app-fg-dark">Ảnh</Text>
                <Text className="text-[14px] font-semibold text-app-primary dark:text-app-primary-dark">
                  {photoItems.length > 0 ? `${photoItems.length} ảnh` : 'Chưa có ảnh'}
                </Text>
              </View>

              {photoItems.length === 0 ? (
                <Text className="text-sm text-app-muted-fg dark:text-app-muted-fg-dark">
                  Chưa có ảnh từ bài viết.
                </Text>
              ) : (
                <View className="flex-row flex-wrap justify-between gap-y-2">
                  {photoItems.slice(0, 6).map((imageUrl, index) => (
                    <Image
                      key={`${imageUrl}-${index}`}
                      source={{ uri: imageUrl }}
                      className="aspect-square w-[32%] rounded-lg"
                      resizeMode="cover"
                    />
                  ))}
                </View>
              )}
            </AppCard>
          </View> */}

          <View className="mt-4 mb-3">
            <Text className="mb-3 text-[20px] font-bold text-app-fg dark:text-app-fg-dark">
              Bài viết
            </Text>

            <View className="mb-1 flex-row rounded-2xl bg-app-surface-elevated p-1 dark:bg-app-surface-elevated-dark">
              <Pressable
                onPress={() => setActivePostTab('posts')}
                className={`h-10 flex-1 items-center justify-center rounded-xl ${activePostTab === 'posts'
                  ? 'bg-app-surface dark:bg-app-surface-dark'
                  : ''
                  }`}
              >
                <Text className="text-sm font-semibold text-app-fg dark:text-app-fg-dark">
                  Của tôi
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setActivePostTab('shares')}
                className={`h-10 flex-1 items-center justify-center rounded-xl ${activePostTab === 'shares'
                  ? 'bg-app-surface dark:bg-app-surface-dark'
                  : ''
                  }`}
              >
                <Text className="text-sm font-semibold text-app-fg dark:text-app-fg-dark">
                  Chia sẻ
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    ),
    [
      activePostTab,
      bioText,
      coverImage,
      currentUser,
      displayName,
      friendItems,
      isFriendsError,
      isFriendsLoading,
      profileAvatar,
      router,
    ],
  );

  if (isCurrentUserLoading && !currentUser) {
    return (
      <View className="flex-1 items-center justify-center bg-app-bg dark:bg-app-bg-dark">
        <ActivityIndicator size="large" color="#0ea5e9" />
      </View>
    );
  }

  if (isCurrentUserError && !currentUser) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-app-bg px-6 dark:bg-app-bg-dark">
        <Text className="text-center text-base font-semibold text-app-fg dark:text-app-fg-dark">
          Không thể tải thông tin cá nhân
        </Text>
        <Text className="text-center text-sm text-app-muted-fg dark:text-app-muted-fg-dark">
          {currentUserError instanceof Error
            ? currentUserError.message
            : 'Vui lòng kiểm tra kết nối mạng và thử lại.'}
        </Text>
        <Pressable
          onPress={() => void refetchCurrentUser()}
          className="mt-1 rounded-full bg-app-primary px-5 py-2.5 active:opacity-80 dark:bg-app-primary-dark"
        >
          <Text className="text-sm font-semibold text-white">Thử lại</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <View className="flex-1 bg-app-bg dark:bg-app-bg-dark">
        <FeedList
          items={feedItems}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          isLoading={isLoading}
          isError={isError}
          errorMessage={errorMessage}
          isFetchingNextPage={isFetchingNextPage}
          hasNextPage={hasNextPage}
          onLoadMore={handleLoadMore}
          refreshing={refreshing}
          onRefresh={handleRefreshPress}
          scrollEnabled
          listHeaderComponent={header}
          contentContainerStyle={feedContentContainerStyle}
          emptyText={
            activePostTab === 'posts'
              ? 'Chưa có bài viết nào.'
              : 'Chưa có bài chia sẻ nào.'
          }
          estimatedItemSize={420}
          getItemType={getItemType}
          bodyHorizontalPadding={16}
        />
      </View>

      <ProfileEditModal
        visible={isEditModalOpen}
        defaultFirstName={currentUser?.firstName ?? ''}
        defaultLastName={currentUser?.lastName ?? ''}
        defaultBio={currentUser?.bio ?? ''}
        defaultLocation={currentUser?.location ?? ''}
        defaultJobTitle={currentUser?.jobTitle ?? ''}
        defaultCompany={currentUser?.company ?? ''}
        defaultSchool={currentUser?.school ?? ''}
        defaultInterests={currentUser?.interests ?? []}
        defaultAvatarUrl={profileAvatar}
        defaultCoverUrl={coverImage || DEFAULT_COVER}
        isSaving={updateProfile.isPending}
        onClose={() => setIsEditModalOpen(false)}
        onSave={(values) => void handleSaveProfile(values)}
      />
    </>
  );
}



