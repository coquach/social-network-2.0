import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { UserProfileInfo } from './_components/user-profile-info';
import { ProfileTabs } from './_components/profile-tabs';
import { ProfileContentGuard } from './_components/profile-content-guard';
import { ProfileSidebar } from './_components/profile-sidebar';

const ProfileLayout = async ({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ userId: string }>;
}>) => {
  const { userId } = await params;
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) {
    redirect('/sign-in');
  }

  return (
    <div className="min-h-full bg-[#F8FAFC] dark:bg-background">
      <header className="w-full border-b border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          <UserProfileInfo />
          <ProfileTabs userId={userId} />
        </div>
      </header>

      <div className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8">
        <ProfileContentGuard>
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
            <ProfileSidebar userId={userId} />
            <div className="min-w-0 lg:col-start-2">{children}</div>
          </div>
        </ProfileContentGuard>
      </div>
    </div>
  );
};

export default ProfileLayout;
