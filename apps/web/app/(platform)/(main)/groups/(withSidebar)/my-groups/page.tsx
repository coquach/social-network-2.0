import type { Metadata } from 'next';
import { groupService, queryKeys } from '@repo/shared';
import { QueryErrorBoundary } from '@/components/query-error-boundary';
import { getQueryClient } from '@/lib/query-client';
import { initServerApi } from '@/lib/server-api-init';
import { auth } from '@clerk/nextjs/server';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { redirect } from 'next/navigation';
import { MyGroupsList } from './my-groups-list';

export const metadata: Metadata = {
  title: 'Nhóm của tôi',
  description: 'Danh sách nhóm bạn đang tham gia.',
};

export default async function MyGroupsPage() {
  const { getToken } = await auth();

  const token = await getToken();
  if (!token) {
    redirect('/sign-in');
  }
  initServerApi();
  const queryClient = getQueryClient();
  await queryClient
    .infiniteQuery({
      queryKey: queryKeys.groups.myGroups(),
      queryFn: ({ pageParam }) =>
        groupService.getMyGroups({
          limit: 20,
          cursor: pageParam as string | undefined,
        }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    })
    .catch(() => undefined);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <QueryErrorBoundary>
        <div className="p-2">
          <MyGroupsList />
        </div>
      </QueryErrorBoundary>
    </HydrationBoundary>
  );
}
