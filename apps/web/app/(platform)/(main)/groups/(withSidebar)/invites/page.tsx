import type { Metadata } from 'next';
import { groupService, queryKeys } from '@repo/shared';
import { getQueryClient } from '@/lib/query-client';
import { initServerApi } from '@/lib/server-api-init';
import { auth } from '@clerk/nextjs/server';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { redirect } from 'next/navigation';
import { InvitedGroupsList } from './invited-groups-list';

export const metadata: Metadata = {
  title: 'Lời mời nhóm',
  description: 'Lời mời tham gia nhóm dành cho bạn.',
};

export default async function InvitedGroupsPage() {
  const { getToken } = await auth();

  const token = await getToken();
  if (!token) {
    redirect('/sign-in');
  }
  initServerApi();
  const queryClient = getQueryClient();
  await queryClient
    .infiniteQuery({
      queryKey: queryKeys.groups.invited(),
      queryFn: ({ pageParam }) =>
        groupService.getInvitedGroups({
          limit: 20,
          cursor: pageParam as string | undefined,
        }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    })
    .catch(() => undefined);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <div className="p-2">
        <InvitedGroupsList />
      </div>
    </HydrationBoundary>
  );
}
