import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppKeyboardAvoidingView } from '~/components/ui/app-keyboard-avoiding-view';
import { PrimaryButton } from '~/components/ui/app-button';
import { AppHeader } from '~/components/ui/app-header';
import { AppScreen } from '~/components/ui/app-screen';

import {
  RootType,
  TargetType,
  toPostSnapshot,
  usePost,
  useUserSummary,
} from '@repo/shared';

import { CommentList } from '~/components/comment/comment-list';
import {
  CommentInput,
  CommentInputRef,
} from '~/components/comment/comment-input';
import { PostAction } from '~/components/post/post-action';
import { PostContent } from '~/components/post/post-content';
import { PostHeader } from '~/components/post/post-header';
import { PostStats } from '~/components/post/post-stats';
import { appThemeColors } from '~/constants/theme';
import { useAppTheme } from '~/providers/theme-provider';
import { MediaCarousel } from '~/components/posts/media-carousel';



/** ================= MAIN ================= */
function PostDetailScreenContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { resolvedTheme } = useAppTheme();
  const colors = appThemeColors[resolvedTheme];

  const { postId, isCommentPressed } = useLocalSearchParams<{
    postId: string;
    isCommentPressed?: string;
  }>();

  /** ================= DATA ================= */
  const {
    data: post,
    isLoading,
    isError,
  } = usePost(postId ?? '', {
    enabled: Boolean(postId),
  });

  const { data: postAuthor } = useUserSummary(post?.userId ?? '', {
    enabled: Boolean(post?.userId) && !post?.user,
  });

  const postSnapshot = React.useMemo(() => {
    if (!post) return null;
    const baseSnapshot = toPostSnapshot(post);
    if (baseSnapshot.user || !postAuthor) {
      return baseSnapshot;
    }
    return {
      ...baseSnapshot,
      user: postAuthor,
    };
  }, [post, postAuthor]);

  const hasMedia = (post?.media?.length ?? 0) > 0;

  /** ================= KEYBOARD ================= */

  const closeKeyboardThen = React.useCallback((next: () => void) => {
    Keyboard.dismiss();
    inputRef.current?.blur();

    setTimeout(() => {
      next();
    }, 120);
  }, []);

  /** ================= REFS ================= */
  const listRef = React.useRef<any>(null);
  const inputRef = React.useRef<CommentInputRef>(null);
  const commentOffsetY = React.useRef(0);

  /** ================= AUTO SCROLL ================= */
  React.useEffect(() => {
    if (!post || isCommentPressed !== 'true') return;

    const timer = setTimeout(() => {
      listRef.current?.scrollToOffset({
        offset: commentOffsetY.current - insets.top,
        animated: true,
      });

      inputRef.current?.focus();
    }, 100);

    return () => {
      clearTimeout(timer);
    };
  }, [post, isCommentPressed, insets.top]);

  /** ================= HEADER ================= */
  const header = React.useMemo(() => {
    if (!post || !postSnapshot) return null;

    return (
      <View
        onLayout={(e) => {
          commentOffsetY.current = e.nativeEvent.layout.height;
        }}
        className="border border-app-border bg-app-surface dark:border-app-border-dark dark:bg-app-surface-dark"
      >
        <View className="mt-4 px-3">
          <PostContent
            text={post.content}
            collapsedLines={hasMedia ? 4 : 8}
            defaultExpanded={!hasMedia}
          />
        </View>

        {hasMedia && (
          <View className="mt-3">
            <MediaCarousel media={post.media} />
          </View>
        )}

        <View className="mt-1 px-3 pb-1">
          <PostStats
            targetId={post.id}
            targetType={TargetType.POST}
            stats={post.postStat}
            data={postSnapshot}
            isShare
          />
        </View>

        <PostAction
          reactType={post.reactedType}
          rootId={post.id}
          rootType={RootType.POST}
          data={postSnapshot}
          isShare
          onPressComment={() => {
            inputRef.current?.focus();
            listRef.current?.scrollToOffset({
              offset: commentOffsetY.current - insets.top,
              animated: true,
            });
          }}
        />
      </View>
    );
  }, [post, postSnapshot, hasMedia, insets.top]);

  /** ================= STATES ================= */
  if (!postId) return <PostNotFound />;

  if (isLoading) {
    return (
      <AppScreen className="px-0 pt-0 pb-0">
        <AppHeader title="Bài viết" variant="bordered" />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      </AppScreen>
    );
  }

  if (isError || !post || !postSnapshot) {
    return <PostNotFound />;
  }

  /** ================= UI ================= */
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />

      <AppKeyboardAvoidingView style={{ flex: 1 }}>
        {/* HEADER NAV */}
        <View
          style={{ paddingTop: insets.top + 10 }}
          className="px-4 pb-3 bg-app-bg dark:bg-app-bg-dark"
        >
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => {
                closeKeyboardThen(() => {
                  router.back();
                });
              }}
            >
              <Ionicons name="chevron-back" size={21} />
            </Pressable>

            <View className="flex-1 overflow-hidden">
              <PostHeader
                data={postSnapshot}
                postId={post.id}
                createdAt={post.createdAt}
                audience={post.audience}
              />
            </View>
          </View>
        </View>

        {/* LIST */}
        <CommentList
          ref={listRef}
          rootId={post.id}
          rootType={RootType.POST}
          listHeaderComponent={header}
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom + 16, 24),
          }}
          style={{ flex: 1 }}
        />

        {/* INPUT (FIX CHUẨN) */}
        <View
          style={{ paddingBottom: Math.max(insets.bottom, 12) }}
          className="pt-1 bg-app-bg dark:bg-app-bg-dark"
        >
          <CommentInput
            ref={inputRef}
            rootId={post.id}
            rootType={RootType.POST}
          />
        </View>
      </AppKeyboardAvoidingView>
    </>
  );
}

/** ================= FALLBACK ================= */
function PostNotFound() {
  const router = useRouter();
  const { resolvedTheme } = useAppTheme();
  const colors = appThemeColors[resolvedTheme];

  const handleGoBack = React.useCallback(() => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/');
  }, [router]);

  return (
    <AppScreen className="px-0 pt-0 pb-0">
      <AppHeader title="Bài viết" variant="bordered" />
      <View className="flex-1 items-center justify-center px-6">
        <View className="mb-4 h-16 w-16 items-center justify-center rounded-2xl bg-app-surface-elevated dark:bg-app-surface-elevated-dark">
          <Ionicons
            name="document-text-outline"
            size={30}
            color={colors.mutedForeground}
          />
        </View>
        <Text className="text-center text-lg font-bold text-app-fg dark:text-app-fg-dark">
          Bài viết không còn tồn tại
        </Text>
        <Text className="mt-1.5 text-center text-sm leading-5 text-app-muted-fg dark:text-app-muted-fg-dark">
          Bài viết này có thể đã bị xóa hoặc bạn không có quyền xem.
        </Text>
        <PrimaryButton className="mt-6 px-6" onPress={handleGoBack}>
          Quay lại
        </PrimaryButton>
      </View>
    </AppScreen>
  );
}

/** ================= EXPORT ================= */
export default function PostDetailScreen() {
  return <PostDetailScreenContent />;
}
