'use client';

import { useState } from 'react';

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

import { GroupAdminJoinRequestsSection } from './_components/join-request/admin-join-request-section';
import { GroupAdminLogsSection } from './_components/logs/admin-logs-section';
import { GroupAdminMembersSection } from './_components/members/admin-members-section';
import { GroupAdminPostsSection } from './_components/posts/admin-posts-section';

type GroupAdminPanelProps = {
  groupId: string;
};

type AdminTabKey = 'members' | 'posts' | 'joinRequests' | 'reports' | 'logs';

const TABS: { key: AdminTabKey; label: string; desc?: string }[] = [
  {
    key: 'members',
    label: 'Quản lý thành viên',
    desc: 'Vai trò, quyền, trạng thái',
  },
  { key: 'posts', label: 'Kiểm duyệt bài', desc: 'Duyệt / từ chối bài viết' },
  {
    key: 'joinRequests',
    label: 'Yêu cầu tham gia',
    desc: 'Xử lý yêu cầu vào nhóm',
  },
  { key: 'logs', label: 'Nhật ký hoạt động', desc: 'Xem hoạt động quản trị' },
];

export const GroupAdminPanel = ({ groupId }: GroupAdminPanelProps) => {
  const [activeTab, setActiveTab] = useState<AdminTabKey>('members');
  const isMobile = useIsMobile();

  return (
    <SidebarProvider defaultOpen className="min-h-0 items-start">
      <div className="flex w-full items-start gap-6">
        {/* Sidebar tabs */}
        <Sidebar
          collapsible={isMobile ? 'offcanvas' : 'none'}
          className="hidden h-fit shrink-0 rounded-xl border not-dark:bg-white shadow-md md:flex lg:w-[340px] xl:w-[360px] dark:bg-card"
        >
          <SidebarHeader className="p-2">
            <div className="rounded-lg border not-dark:border-sky-100 not-dark:bg-sky-50 px-2 py-3 dark:bg-sky-500/10 dark:border-border">
              <h2 className="text-sm font-semibold text-sky-600 dark:text-sky-400">Quản lý nhóm</h2>
              <p className="text-[11px] text-sky-500/80 dark:text-slate-400">
                Chỉ hiển thị với quản trị viên / mod.
              </p>
            </div>
          </SidebarHeader>

          <SidebarContent className="px-2 pb-2">
            <SidebarGroup>
              <SidebarMenu>
                {TABS.map((tab) => (
                  <SidebarMenuItem key={tab.key}>
                    <SidebarMenuButton
                      type="button"
                      isActive={activeTab === tab.key}
                      onClick={() => setActiveTab(tab.key)}
                      className={cn(
                        'group/tab h-auto items-start gap-1.5 px-3 py-2 text-left border border-transparent',
                        'data-[active=true]:bg-sky-500 data-[active=true]:text-white data-[active=true]:shadow-md data-[active=true]:border-sky-500 dark:data-[active=true]:bg-sky-500/15 dark:data-[active=true]:text-sky-300 dark:data-[active=true]:border-sky-400/30',
                        'not-dark:text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.08] dark:hover:text-white'
                      )}
                    >
                      <div className="flex flex-col">
                        <span>{tab.label}</span>
                        {tab.desc && (
                          <span
                            className={cn(
                              'text-[11px]',
                              activeTab === tab.key
                                ? 'text-sky-50/90 dark:text-sky-200'
                                : 'not-dark:text-slate-500 group-hover/tab:text-slate-700 dark:text-slate-400 dark:group-hover/tab:text-slate-200'
                            )}
                          >
                            {tab.desc}
                          </span>
                        )}
                      </div>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>

        {/* Content */}
        <main className="flex-1 min-w-0">
          <div className="mb-3 flex items-center gap-2 md:hidden">
            <SidebarTrigger />
            <div className="text-sm font-semibold not-dark:text-slate-700 dark:text-muted-foreground">
              {TABS.find((tab) => tab.key === activeTab)?.label}
            </div>
          </div>

          {activeTab === 'members' && (
            <GroupAdminMembersSection groupId={groupId} />
          )}
          {activeTab === 'posts' && <GroupAdminPostsSection groupId={groupId} />}
          {activeTab === 'joinRequests' && (
            <GroupAdminJoinRequestsSection groupId={groupId} />
          )}
          {activeTab === 'logs' && <GroupAdminLogsSection groupId={groupId} />}
        </main>
      </div>
    </SidebarProvider>
  );
};
