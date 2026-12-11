'use client';

import { SidebarCustom } from '@/components/side-bar-custom';
import { useAuth } from '@clerk/nextjs';
import {
  FcBusinessman,
  FcCollaboration,
  FcConferenceCall,
  FcAdvertising,
  FcLike,
  FcFeedback,
  FcSearch,
  FcSettings,
} from 'react-icons/fc';
import { ContactList } from './_components/contact-list';
import { QuickLinksCard } from './_components/quick-links-card';
import { MusicRecommendations } from './_components/music-recommendations';

const NewsFeedLayout = ({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) => {
  const { userId } = useAuth();
  return (
    <div className="grid grid-cols-4 w-full">
      <aside
        aria-label="Thanh bên trái"
        className="w-1/4 top-16 h-[calc(100vh-4rem)] p-2 pb-6 overflow-y-auto overscroll-contain app-scroll fixed left-0 hidden sm:flex sm:flex-col justify-start"
      >
        <SidebarCustom
          items={[
            {
              label: 'Trang cá nhân',
              href: `/profile/${userId}`,
              icon: FcBusinessman,
            },
            {
              label: 'Bạn bè',
              href: '/friends',
              icon: FcCollaboration,
            },
            {
              label: 'Nhóm',
              href: '/groups',
              icon: FcConferenceCall,
            },
            {
              label: 'Tin nhắn',
              href: '/conversations',
              icon: FcFeedback,
            },
            {
              label: 'Tìm kiếm',
              href: '/search',
              icon: FcSearch,
            },
            {
              label: 'Thông báo',
              href: '/notifications',
              icon: FcAdvertising,
            },
            {
              label: 'Nhật ký cảm xúc',
              href: '/emotions',
              icon: FcLike,
            },
            {
              label: 'Cài đặt',
              href: '/settings',
              icon: FcSettings,
            },
          ]}
        />
      </aside>

      <div className="col-span-4 sm:col-start-2 lg:col-start-2 sm:col-span-3 lg:col-span-2 px-2 sm:px-6 lg:px-8">
        {children}
      </div>

      <aside
        aria-label="Thanh bên phải"
        className="hidden lg:block lg:fixed lg:right-0 lg:top-16 lg:h-[calc(100vh-4rem)] lg:w-1/4 overflow-y-auto overscroll-contain app-scroll"
      >
        <div className="flex flex-col gap-4 pt-4 pl-2 pr-4 pb-24">
          <MusicRecommendations />
          <ContactList />
          <QuickLinksCard />
        </div>
      </aside>
    </div>
  );
};

export default NewsFeedLayout;
