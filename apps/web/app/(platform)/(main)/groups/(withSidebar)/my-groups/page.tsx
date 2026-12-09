import type { Metadata } from 'next';
import { groupService } from '@repo/shared';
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
  await queryClient.prefetchQuery({
    queryKey: ['my-groups'],
    queryFn: () => groupService.getMyGroups({ limit: 10 }),
  });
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
