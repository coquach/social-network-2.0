'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const tabs = [
  { label: 'Bài đăng', segment: '' },
  { label: 'Đã chia sẻ', segment: '/shared' },
  { label: 'Bạn bè', segment: '/friends' },
];

export const ProfileTabs = ({ userId }: { userId: string }) => {
  const pathname = usePathname();

  return (
    <nav aria-label="Nội dung trang cá nhân" className="border-t border-slate-100 px-4 sm:px-6 md:px-8">
      <ul className="flex gap-5 sm:gap-8">
        {tabs.map(({ label, segment }) => {
          const href = `/profile/${userId}${segment}`;
          const isActive = pathname === href;

          return (
            <li key={segment}>
              <Link
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'block whitespace-nowrap border-b-[3px] px-0.5 py-3 text-sm font-medium transition-colors sm:py-3.5',
                  isActive
                    ? 'border-cyan-500 text-sky-800'
                    : 'border-transparent text-slate-600 hover:border-cyan-200 hover:text-sky-800',
                )}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
