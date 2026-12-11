'use client';
import { Logo } from '@/components/logo';
import { ClerkLoaded, ClerkLoading, UserButton } from '@clerk/nextjs';

import { Skeleton } from '@/components/ui/skeleton';
import { usePathname } from 'next/navigation';
import { MessageDropdown } from './messages-dropdown';
import { NotificationDropdown } from './notification-dropdown';
import { Search } from './search';
import { Tabs } from './tabs';
import { ThemeSwitcher } from './theme-switcher';
import { Settings, Sparkles } from 'lucide-react';
import Link from 'next/link';

export const Navbar = () => {
  const pathname = usePathname();

  const showMessageDropdown = !pathname?.startsWith('/conversations');
  return (
    <nav className="fixed z-50 top-0 left-0 w-screen h-16 border-b border-slate-200 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-950 flex items-center px-4">
      <div className="grid grid-cols-4 w-full">
        <div className="col-span-1 h-full  p-2 md:pr-2 flex items-center gap-2">
          <Logo />

          {/* Search bar */}
          <Search />
        </div>

        <Tabs />

        <div className="ml-auto col-span-3 md:col-span-1">
          <div className="flex items-center ml-auto gap-4 p-2 ">
            <div className="h-full flex items-center">
              <ThemeSwitcher size="sm" />
            </div>
            <Link
              href="/assistant"
              aria-label="Trợ lý AI"
              className="md:hidden flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary hover:bg-primary/20 transition"
            >
              <Sparkles className="h-4 w-4" />
            </Link>
            {showMessageDropdown && (
              <div className="h-full">
                <MessageDropdown />
              </div>
            )}
            <div className="h-full py-3">
              <NotificationDropdown />
            </div>

            <ClerkLoading>
              <Skeleton className="h-10 w-10 rounded-full" />
            </ClerkLoading>
            <ClerkLoaded>
              <UserButton>
                <UserButton.MenuItems>
                  <UserButton.Link
                    label="Cài đặt hệ thống"
                    labelIcon={<Settings className="h-4 w-4" />}
                    href="/settings"
                  />
                </UserButton.MenuItems>
              </UserButton>
            </ClerkLoaded>
          </div>
        </div>
      </div>
    </nav>
  );
};
