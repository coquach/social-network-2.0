import { auth } from '@clerk/nextjs/server';

import {
  getCachedGroupMembers,
} from '@/lib/cached-fetchers';
import type { GroupMemberFilter } from '@repo/shared';
import { getQueryClient } from '@/lib/query-client';
import { GroupMemberStatus } from "@repo/shared";
import { dehydrate, HydrationBoundary, infiniteQueryOptions } from '@tanstack/react-query';
import { MemberSection } from './member-section';

type MembersPageProps = {
  params: Promise<{ groupId: string }>;
};

export default async function GroupMembersPage({ params }: MembersPageProps) {
  const { groupId } = await params;

  const queryClient = getQueryClient();
  const { getToken } = await auth();
  const token = await getToken();

  const filter: GroupMemberFilter = {
    status: GroupMemberStatus.ACTIVE,
    limit: 20,
  };

  if (token) {
    await queryClient.prefetchInfiniteQuery(
      infiniteQueryOptions({
        queryKey: ['group-members', groupId, filter],
        queryFn: ({ pageParam }) =>
          getCachedGroupMembers(groupId, {
            ...filter,
            cursor: pageParam as string | undefined,
          } as GroupMemberFilter),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (lastPage: any) =>
          lastPage?.hasNextPage ? (lastPage.nextCursor ?? undefined) : undefined,
      })
    );
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
 
        <MemberSection groupId={groupId} />
    
    </HydrationBoundary>
  );
}
