'use client';

import { CommentInput } from '@/components/comment/comment-input';
import { CommentList } from '@/components/comment/comment-list';
import { PostCardFull } from '@/components/post/post-card-full';
import { RootType, TargetType } from '@repo/shared';

import PostActions from '@/components/post/post-action';

import PostHeader from '@/components/post/post-header';
import PostStats from '@/components/post/post-stats';
import { usePost, useUser } from '@repo/shared/hooks';
import { cn } from '@/lib/utils';
import { mapPostToSnapshot } from '@/utils/map-post-to-snapshot';
import { MediaCarousel } from './_components/media-carousel';
import { TextCollapse } from '@/components/text-collapse';

export default function PostDetailView({ postId }: { postId: string }) {
  const { data: post, isLoading, isError } = usePost(postId);
  const { data: postAuthor } = useUser(post?.userId ?? '', {
    enabled: !!post?.userId && !post?.user,
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border bg-white h-[70vh]" />
          <PostCardFull.Skeleton />
        </div>
      </div>
    );
  }

  if (isError || !post) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 text-center text-gray-500">
        Không tải được bài viết.
      </div>
    );
  }
  const baseSnapshot = mapPostToSnapshot(post, {
    previewLimit: post?.media?.length ?? 0,
  });
  const snapshot = baseSnapshot.user || !postAuthor
    ? baseSnapshot
    : { ...baseSnapshot, user: postAuthor };

  const hasMedia = (post.media?.length ?? 0) > 0;

  return (
    <section className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:h-full lg:px-8">
      <div
        className={cn(
          'grid gap-4 lg:h-full lg:grid-rows-[minmax(24rem,1fr)]',
          hasMedia ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
        )}
      >
        {/* LEFT: media (chỉ render nếu có) */}
        {hasMedia && (
          <div className="h-[55dvh] min-h-80 min-w-0 overflow-hidden rounded-2xl border border-border bg-slate-100 lg:h-auto lg:min-h-0 dark:bg-slate-950">
            <MediaCarousel
              media={post.media}
              imageSizes="(min-width: 1320px) 620px, (min-width: 1024px) calc(50vw - 2.5rem), (min-width: 640px) calc(100vw - 3rem), calc(100vw - 2rem)"
            />
          </div>
        )}

        {/* RIGHT: post + comments (full width nếu không có media) */}
        <div className="flex h-[70dvh] min-h-96 min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white lg:h-auto lg:min-h-0">
          <div className="app-scroll flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="shrink-0 px-4 pt-4">
              <PostHeader
                data={snapshot}
                postId={snapshot.postId}
                userId={snapshot.userId}
                audience={snapshot.audience}
                createdAt={snapshot.createdAt}
              />

              <div className="mt-3">
                <TextCollapse
                  text={snapshot.content}
                  maxLength={100}
                  className="min-w-0 text-[15px] leading-6 text-slate-800"
                  buttonClassName="mt-1 text-sm"
                />
              </div>

              <div className="mt-3">
                <PostStats
                  targetId={snapshot.postId}
                  targetType={TargetType.POST}
                  stats={snapshot.postStat}
                  data={snapshot}
                  isShare
                />
              </div>

              <div className="mt-2">
                <PostActions
                  reactType={snapshot.reactedType}
                  rootId={snapshot.postId}
                  rootType={RootType.POST}
                  data={snapshot}
                  isShare
                  disableCommentModal
                />
              </div>
            </div>

            <div className="flex flex-1 flex-col px-4 py-4">
              <CommentList
                postId={snapshot.postId}
                ownerPostId={snapshot.userId}
                rootType={RootType.POST}
                className="flex-1"
              />
            </div>
          </div>

          <div className="shrink-0 rounded-b-2xl border-t border-slate-200 px-4 py-3">
            <CommentInput
              rootId={snapshot.postId}
              rootType={RootType.POST}
              placeholder="Viết bình luận..."
            />
          </div>
        </div>
      </div>
    </section>
  );
}
