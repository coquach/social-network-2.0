import { GroupHeader } from "./_components/group-header";
import { GroupTabs } from "./_components/group-tabs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getQueryClient } from "@/lib/query-client";
import { initServerApi } from "@/lib/server-api-init";
import { ReactNode } from "react";
import { groupService } from "@repo/shared";
import { GroupPermissionProvider } from "@/contexts/group-permission-context";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";

type Props = {
  children: ReactNode;
  params: Promise<{ groupId: string }>;
};

const GroupDetailsLayout = async ({ children, params }: Props) => {
  const { getToken } = await auth();
  const { groupId } = await params;

  const token = await getToken();
  if (!token) {
    redirect("/sign-in");
  }

  initServerApi();
  const queryClient = getQueryClient();

  // SSR prefetch cho query 'get-group-by-id'
  await queryClient.prefetchQuery({
    queryKey: ["get-group-by-id", groupId],
    queryFn: async () => groupService.getGroupById(groupId),
  });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <GroupPermissionProvider groupId={groupId}>
        <div className="not-dark:bg-slate-50/70 dark:bg-background">
          <div className="mx-auto max-w-[1320px] space-y-6 px-4 pb-10 sm:px-6 lg:px-8">
            <div className="overflow-hidden rounded-b-2xl border not-dark:border-slate-200 not-dark:bg-white shadow-sm dark:bg-card dark:border-border">
              <GroupHeader />
              <GroupTabs />
            </div>
            <section className="pt-4 pb-10">
              {children}
            </section>
          </div>
        </div>
      </GroupPermissionProvider>
    </HydrationBoundary>
  );
};

export default GroupDetailsLayout;
