import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Thông báo',
  description: 'Cập nhật thông báo mới nhất.',
};

const NotificationsLayout = ({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) => {
  return (
    <div className="min-h-[calc(100vh-4rem)] bg-slate-50">
      {children}
    </div>
  );
};

export default NotificationsLayout;
