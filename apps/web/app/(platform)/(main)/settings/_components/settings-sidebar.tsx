'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  Shield, 
  Lock, 
  Eye, 
  Activity, 
  History, 
  Bell, 
  HelpCircle,
  ChevronRight,
  Globe
} from 'lucide-react';
import { cn } from '@/lib/utils';

const sidebarGroups = [
  {
    title: 'Tài khoản & Riêng tư',
    items: [
      {
        id: 'account',
        label: 'Trung tâm tài khoản',
        icon: Eye,
        href: '/settings/account',
        isComingSoon: true,
      },
      {
        id: 'privacy',
        label: 'Quyền riêng tư',
        icon: Lock,
        href: '/settings/privacy',
      },
      {
        id: 'privacy-policy',
        label: 'Chính sách quyền riêng tư',
        icon: Shield,
        href: '/settings/privacy-policy',
      },
      {
        id: 'terms-of-service',
        label: 'Điều khoản sử dụng',
        icon: Shield,
        href: '/settings/terms-of-service',
      },
    ]
  },
  {
    title: 'Hoạt động & Thông báo',
    items: [
      {
        id: 'notifications',
        label: 'Thông báo',
        icon: Bell,
        href: '/settings/notification-settings',
      },
      {
        id: 'activity',
        label: 'Nhật ký hoạt động',
        icon: Activity,
        href: '/settings/activity',
      },
      {
        id: 'moderation',
        label: 'Lịch sử kiểm duyệt',
        icon: History,
        href: '/settings/moderation-history',
      },
    ]
  },
  {
    title: 'Tùy chỉnh & Hỗ trợ',
    items: [
      {
        id: 'language',
        label: 'Ngôn ngữ',
        icon: Globe,
        href: '/settings/language',
        isComingSoon: true,
      },
      {
        id: 'support',
        label: 'Trợ giúp và hỗ trợ',
        icon: HelpCircle,
        href: '/settings/support',
      },
    ]
  }
];

export function SettingsSidebar() {
  const pathname = usePathname();

  return (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-full max-w-sm dark:bg-card dark:border-border">
      <div className="p-6 border-b border-slate-100 dark:border-border">
        <h1 className="text-xl font-bold text-slate-900 dark:text-foreground">Cài đặt</h1>
      </div>
      
      <nav className="flex-1 overflow-y-auto p-4 space-y-8 app-scroll">
        {sidebarGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <h2 className="px-3 text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">
              {group.title}
            </h2>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = pathname === item.href || (pathname === '/settings' && item.id === 'privacy');
                const Icon = item.icon;
                
                return (
                  <Link
                    key={item.id}
                    href={item.isComingSoon ? '#' : item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all relative group",
                      isActive 
                        ? "bg-sky-50 text-sky-600 font-semibold dark:bg-sky-500/15 dark:text-sky-400"
                        : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/[0.08] dark:hover:text-white",
                      item.isComingSoon && "opacity-60 cursor-default"
                    )}
                  >
                    <div className={cn(
                      "flex items-center justify-center h-8 w-8 rounded-lg shrink-0",
                      isActive ? "bg-white shadow-sm dark:bg-sky-500/15" : "bg-slate-100 group-hover:bg-white dark:bg-muted dark:group-hover:bg-white/[0.08]"
                    )}>
                      <Icon className={cn("h-4 w-4", isActive ? "text-sky-600 dark:text-sky-400" : "text-slate-500 dark:text-slate-400 dark:group-hover:text-white")} />
                    </div>
                    <span className="flex-1 text-[14.5px] truncate">{item.label}</span>
                    {isActive && (
                      <div className="absolute right-3 h-1.5 w-1.5 rounded-full bg-sky-500" />
                    )}
                    {item.isComingSoon && (
                      <span className="text-[9px] font-bold uppercase tracking-tight text-slate-400 px-1 border border-slate-200 rounded dark:border-border">Sắp có</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}
