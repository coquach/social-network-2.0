import type { Metadata } from 'next';
import { queryKeys } from '@repo/shared';
import { getCachedRecommendedGroups } from '@/lib/cached-fetchers';
import { QueryErrorBoundary } from '@/components/query-error-boundary';
import { getQueryClient } from '@/lib/query-client';
import { auth } from '@clerk/nextjs/server';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { redirect } from 'next/navigation';
import { ExploreList } from './explore-list';

export const metadata: Metadata = {
  title: 'Khám phá nhóm',
  description: 'Khám phá những nhóm phù hợp với bạn.',
};

export default async function GroupExplorePage() {
  const { getToken } = await auth();

  const token = await getToken();
  if (!token) {
    redirect('/sign-in');
  }
  const queryClient = getQueryClient();
  await queryClient
    .infiniteQuery({
      queryKey: queryKeys.groups.recommended(),
      queryFn: async ({ pageParam }) => {
        return await getCachedRecommendedGroups({
          limit: 20,
          cursor: pageParam as string | undefined,
        });
      },
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    })
    .catch(() => undefined);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <QueryErrorBoundary>
        <div className="p-2">
          <ExploreList />
        </div>
      </QueryErrorBoundary>
    </HydrationBoundary>
  );
}
