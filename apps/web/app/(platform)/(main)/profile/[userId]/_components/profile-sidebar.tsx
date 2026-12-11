'use client';

import { PrivacyLevel, useUserFriends } from '@repo/shared';
import { useUser } from '@repo/shared/hooks';
import { CalendarDays, Plus } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { useProfileModal } from '@/store/use-profile-modal';

export const ProfileSidebar = ({ userId }: { userId: string }) => {
  const { data: user } = useUser(userId);
  const openProfile = useProfileModal((state) => state.onOpen);

  if (!user) return null;

  const isSelf = user.relation?.status === 'SELF';
  const visibility = user.privacySettings?.friendListVisibility;
  const canSeeFriends = isSelf || (
    visibility !== PrivacyLevel.PRIVATE &&
    (visibility !== PrivacyLevel.FRIENDS || user.relation?.status === 'FRIEND')
  );
  const bio = user.bio?.trim();
  const joinedAt = user.createdAt ? new Date(user.createdAt) : null;
  const joinedDate = joinedAt && Number.isFinite(joinedAt.getTime())
    ? format(joinedAt, 'dd/MM/yyyy')
    : null;

  return (
    <aside aria-label="Thông tin trang cá nhân" className="min-w-0 space-y-4 lg:sticky lg:top-6 lg:col-start-1 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
      {(isSelf || bio || joinedDate) && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Giới thiệu</h2>
          {bio ? (
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700 dark:text-slate-300">{bio}</p>
          ) : isSelf && (
            <button
              type="button"
              onClick={() => openProfile(userId, 'bio')}
              className="flex w-full items-start gap-2 rounded-xl border border-dashed border-sky-200 bg-sky-50/60 px-3 py-2 text-left text-sm text-sky-800 hover:bg-sky-100 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/50"
            >
              <Plus aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              Thêm tiểu sử ngắn để mọi người hiểu thêm về bạn
            </button>
          )}
          {joinedDate && (
            <p className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-400">
              <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
              Tham gia từ {joinedDate}
            </p>
          )}
          {isSelf && (
            <Button size="sm" variant="outline" className="w-full rounded-xl" onClick={() => openProfile(userId)}>
              Chỉnh sửa chi tiết
            </Button>
          )}
        </section>
      )}
      {canSeeFriends && <ProfileFriendsPreview userId={userId} friendCount={user.friendCount} />}
    </aside>
  );
};

function ProfileFriendsPreview({ userId, friendCount }: { userId: string; friendCount?: number }) {
  const { data, isPending, isError } = useUserFriends(userId, { limit: 12 });
  const friends = data?.pages[0]?.data.slice(0, 6) ?? [];

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">Bạn bè</h2>
          {typeof friendCount === 'number' && (
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{friendCount.toLocaleString('vi-VN')} bạn bè</p>
          )}
        </div>
        <Link href={`/profile/${userId}/friends`} className="shrink-0 rounded-sm text-sm font-medium text-sky-800 hover:underline dark:text-sky-400">
          Xem tất cả
        </Link>
      </div>
      {friends.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2.5">
          {friends.map((friend) => (
            <li key={friend.id} className="min-w-0">
              <Link href={`/profile/${friend.id}`} className="group block min-w-0 rounded-lg text-center">
                <Image
                  src={friend.avatarUrl || '/images/placeholder.png'}
                  alt=""
                  width={56}
                  height={56}
                  className="mx-auto size-12 rounded-full bg-slate-100 object-cover ring-1 ring-slate-200 sm:size-14 dark:bg-slate-800 dark:ring-slate-700"
                />
                <span className="mt-1.5 block truncate text-xs font-medium text-slate-700 group-hover:text-sky-800 dark:text-slate-300 dark:group-hover:text-sky-400">
                  {friend.firstName} {friend.lastName}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {isPending ? 'Đang tải bạn bè…' : isError || (friendCount ?? 0) > 0 ? 'Danh sách xem trước chưa có dữ liệu.' : 'Chưa có bạn bè.'}
        </p>
      )}
    </section>
  );
}
