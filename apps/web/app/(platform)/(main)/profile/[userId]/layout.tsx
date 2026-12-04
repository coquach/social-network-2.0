import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { UserProfileInfo } from './_components/user-profile-info';
import { ProfileTabs } from './_components/profile-tabs';
import { ProfileContentGuard } from './_components/profile-content-guard';

const ProfileLayout = async ({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) => {
  const { getToken } = await auth();
  const token = await getToken();
  if (!token) {
    redirect('/sign-in');
  }

  return (
    <div className="min-h-screen bg-slate-50/70">
      <div className="container mx-auto max-w-6xl space-y-6 px-4 pb-10 lg:px-8">
        <div className="overflow-hidden rounded-b-2xl border border-slate-200 bg-white shadow-sm">
          <UserProfileInfo />
          <ProfileTabs />
        </div>

        <section className="px-4 py-4 max-w-4xl mx-auto">
          <ProfileContentGuard>{children}</ProfileContentGuard>
        </section>
      </div>
    </div>
  );
};

export default ProfileLayout;
