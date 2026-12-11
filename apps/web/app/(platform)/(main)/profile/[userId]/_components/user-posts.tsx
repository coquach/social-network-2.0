'use client';

import { ErrorFallback } from '@/components/error-fallback';
import { ChannelComposer } from '@/components/create-post/channel-composer';
import { PostCardFull } from '@/components/post/post-card-full';
import { AsyncList } from '@/components/ui/async-list';
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll';
import { useUser, useUserPosts } from '@repo/shared/hooks';
import type { PostSnapshotDTO, UserDTO, UserSnapshotDTO } from '@repo/shared';
import { ImageIcon } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';

function ProfileComposer({ user }: { user: UserDTO }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  const prompt = name ? `${name} ơi, bạn đang nghĩ gì thế?` : 'Bạn đang nghĩ gì thế?';

  return (
    <section aria-label="Tạo bài viết mới">
      {isExpanded ? (
        <ChannelComposer placeholder={prompt} autoFocus />
      ) : (
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:px-4 dark:border-slate-800 dark:bg-slate-900">
          <Image
            src={user.avatarUrl || '/images/placeholder.png'}
            alt=""
            width={40}
            height={40}
            className="size-10 shrink-0 rounded-full bg-slate-100 object-cover dark:bg-slate-800"
          />
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            className="min-w-0 flex-1 truncate rounded-full bg-slate-100 px-3.5 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-sky-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {prompt}
          </button>
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            aria-label="Mở trình soạn bài để thêm ảnh"
            className="grid size-10 shrink-0 place-items-center rounded-full text-sky-700 transition-colors hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/60"
          >
            <ImageIcon aria-hidden="true" className="size-5" />
          </button>
        </div>
      )}
    </section>
  );
}

export const UserPosts = ({ userId }: { userId: string }) => {
  const { data: user } = useUser(userId);
  const { data, isLoading, isError, error, fetchNextPage, isFetchingNextPage, hasNextPage } =
    useUserPosts(userId, {});
  const userSnapshot: UserSnapshotDTO | undefined = user
    ? {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        avatarUrl: user.avatarUrl,
      }
    : undefined;

  const allPosts = data?.pages.flatMap((page) => page.data) ?? [];

  const { sentinelRef } = useInfiniteScroll({ hasNextPage, isFetchingNextPage, fetchNextPage });

  return (
    <div className="space-y-4">
      {user?.relation?.status === 'SELF' && <ProfileComposer user={user} />}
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
            data={{
              ...post,
              user: post.user ?? userSnapshot,
              mainEmotion: undefined,
              secondaryEmotions: undefined,
            }}
          />
        )}
        sentinelRef={sentinelRef}
        isFetchingNextPage={isFetchingNextPage}
        loadingMore={<PostCardFull.Skeleton />}
        stagger
      />
    </div>
  );
};
