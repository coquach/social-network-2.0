import { getCachedPostsByGroup } from '@/lib/cached-fetchers';
import { QueryErrorBoundary } from '@/components/query-error-boundary';
import { getQueryClient } from '@/lib/query-client';
import { PostGroupStatus } from '@repo/shared';
import { auth } from '@clerk/nextjs/server';
import { dehydrate, HydrationBoundary, infiniteQueryOptions } from '@tanstack/react-query';
import { redirect } from 'next/navigation';
import { GroupAbout } from './_components/group-about';
import { GroupCreatePost } from './_components/group-create-post';
import { GroupPostList } from './_components/group-post-list';

export default async function GroupIdPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  const { getToken } = await auth();

  const token = await getToken();
  if (!token) {
    redirect('/sign-in');
  }
  const queryClient = getQueryClient();

  await queryClient.prefetchInfiniteQuery(
    infiniteQueryOptions({
      queryKey: ['posts', 'group', groupId, PostGroupStatus.PUBLISHED],
      queryFn: async ({ pageParam }) => {
        return await getCachedPostsByGroup(groupId, {
          limit: 10,
          status: PostGroupStatus.PUBLISHED,
          cursor: pageParam as string | undefined,
        });
      },
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (lastPage: any) =>
        lastPage?.hasNextPage ? (lastPage.nextCursor ?? undefined) : undefined,
    })
  );
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <QueryErrorBoundary>
        <div className="mx-auto grid max-w-4xl items-start gap-6 lg:max-w-none lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
          <GroupAbout />
          <div className="flex min-w-0 flex-col gap-6 lg:col-start-1 lg:row-start-1">
            <GroupCreatePost
              placeholder="Viết gì đó cho nhóm..."
              groupId={groupId}
            />
            <GroupPostList groupId={groupId} />
          </div>
        </div>
      </QueryErrorBoundary>
    </HydrationBoundary>
  );
}
