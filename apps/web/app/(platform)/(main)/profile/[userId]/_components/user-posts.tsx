'use client';

import { ErrorFallback } from '@/components/error-fallback';
import { PostCardFull } from '@/components/post/post-card-full';
import { AsyncList } from '@/components/ui/async-list';
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll';
import { useUser, useUserPosts } from '@repo/shared/hooks';
import type { PostSnapshotDTO, UserSnapshotDTO } from '@repo/shared';

export const UserPosts = ({ userId }: { userId: string }) => {
  const { data, isLoading, isError, error, fetchNextPage, isFetchingNextPage, hasNextPage } =
    useUserPosts(userId, {});
  const { data: profileUser } = useUser(userId);

  const userSnapshot: UserSnapshotDTO | undefined = profileUser
    ? {
        id: profileUser.id,
        firstName: profileUser.firstName,
        lastName: profileUser.lastName,
        avatarUrl: profileUser.avatarUrl,
      }
    : undefined;

  const allPosts = data?.pages.flatMap((page) => page.data) ?? [];

  const { sentinelRef } = useInfiniteScroll({ hasNextPage, isFetchingNextPage, fetchNextPage });

  return (
    <AsyncList<PostSnapshotDTO>
      items={allPosts}
      keyExtractor={(post) => post.postId}
      isLoading={isLoading}
      isError={isError}
      errorState={<ErrorFallback message={error?.message} />}
      skeleton={<PostCardFull.Skeleton />}
      skeletonCount={2}
      emptyState={
        <div className="w-full rounded-2xl border border-dashed border-border bg-card p-12 text-center text-muted-foreground">
          Hiện chưa có bài đăng nào.
        </div>
      }
      renderItem={(post) => (
        <PostCardFull
          data={post.user || !userSnapshot ? post : { ...post, user: userSnapshot }}
        />
      )}
      sentinelRef={sentinelRef}
      isFetchingNextPage={isFetchingNextPage}
      loadingMore={<PostCardFull.Skeleton />}
      stagger
    />
  );
};
