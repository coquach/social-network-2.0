'use client';
import { Camera, MoreHorizontal } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ErrorFallback } from '@/components/error-fallback';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useUser, useCreateConversation } from '@repo/shared/hooks';
import { useImageViewerModal } from '@/store/use-image-viewer-modal';
import { useProfileModal } from '@/store/use-profile-modal';
import {
  useAcceptFriendRequest,
  useBlockUser,
  useCancelFriendRequest,
  useRejectFriendRequest,
  useRemoveFriend,
  useSendFriendRequest,
  useUnblockUser,
} from '@repo/shared';
import {
  Check,
  MessageCircle,
  PenBox,
  ShieldAlert,
  ShieldX,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { CldImage } from 'next-cloudinary';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';

export const UserProfileInfo = () => {
  const params = useParams<{ userId: string }>();
  const userId = params?.userId;
  const router = useRouter();
  const {
    data: fetchedUser,
    isLoading,
    isError,
    error,
  } = useUser(userId as string);

  const { mutate: requestFriend, isPending: isRequesting } =
    useSendFriendRequest();
  const { mutate: acceptFriendRequest, isPending: isAccepting } =
    useAcceptFriendRequest();
  const { mutate: declineFriendRequest, isPending: isDeclining } =
    useRejectFriendRequest();
  const { mutate: cancelFriendRequest, isPending: isCanceling } =
    useCancelFriendRequest();
  const { mutate: removeFriend, isPending: isRemoving } = useRemoveFriend();
  const { mutate: blockUser, isPending: isBlocking } = useBlockUser();
  const { mutate: unblockUser, isPending: isUnblocking } = useUnblockUser();
  const { mutate: createConversation, isPending: isStartingConversation } =
    useCreateConversation();
  const { onOpen: openImageViewer } = useImageViewerModal();
  const profileModal = useProfileModal();

  const isBusy =
    isRequesting ||
    isAccepting ||
    isDeclining ||
    isCanceling ||
    isRemoving ||
    isBlocking ||
    isUnblocking ||
    isStartingConversation;

  if (isLoading) {
    return (
      <div className="w-full">
        <div className="relative">
          <Skeleton className="h-48 w-full rounded-t-none rounded-b-2xl sm:h-56" />
          <div className="px-6 pb-6 md:px-8">
            <div className="-mt-12 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="flex items-end gap-4">
                <Skeleton className="h-24 w-24 rounded-full border-4 border-white shadow-md" />
                <div className="space-y-2 pb-1">
                  <Skeleton className="h-6 w-40" />
                  <Skeleton className="h-4 w-28" />
                </div>
              </div>
              <Skeleton className="h-9 w-28 rounded-full" />
            </div>
            <Skeleton className="mt-4 h-4 w-full max-w-2xl" />
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return <ErrorFallback message={error.message} />;
  }

  if (!fetchedUser) return null;

  const relationStatus = fetchedUser.relation?.status;
  const coverUrl = fetchedUser.coverImage?.url ?? fetchedUser.coverImageUrl;
  const isSelf = relationStatus === 'SELF';
  const isBlocked = relationStatus === 'BLOCKED';
  const avatarSrc = fetchedUser.avatarUrl || '/images/placeholder.png';
  const { postCount, friendCount } = fetchedUser;

  return (
    <div className="w-full">
      <div className="relative">
        <div className="relative h-48 w-full overflow-hidden rounded-b-2xl border-b border-sky-100 bg-sky-100 sm:h-56">
          {coverUrl ? (
            <CldImage
              src={coverUrl}
              alt="Ảnh bìa"
              fill
              sizes="(min-width: 1320px) 1256px, (min-width: 1024px) calc(100vw - 64px), (min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
              className="object-cover"
            />
          ) : (
            <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_15%_20%,#ecfeff,transparent_55%),radial-gradient(ellipse_at_82%_0%,#bae6fd,transparent_67%),linear-gradient(120deg,#a5f3fc,#e0f2fe_58%,#c7d2fe)]">
              <div className="absolute inset-0 bg-[repeating-radial-gradient(ellipse_at_84%_140%,transparent_0_16px,#ffffff65_17px_18px,transparent_19px_31px)]" />
            </div>
          )}
          {!coverUrl && isSelf && (
            <Button
              size="sm"
              variant="outline"
              className="absolute right-4 bottom-3 rounded-full border-white/80 bg-white/90 text-slate-800 shadow-sm hover:bg-white sm:right-6"
              onClick={() => profileModal.onOpen(fetchedUser.id, 'cover')}
            >
              <Camera className="size-4" />
              Thêm ảnh bìa
            </Button>
          )}
          {coverUrl && (
            <button
              type="button"
              onClick={() => openImageViewer(coverUrl, 'Ảnh bìa')}
              className="absolute inset-0 cursor-zoom-in"
              aria-label="Xem ảnh bìa"
            />
          )}
        </div>

        <div className="relative px-4 pb-5 sm:px-6 md:px-8">
          <div className="-mt-9 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="flex items-end gap-4">
              <button
                type="button"
                onClick={() => openImageViewer(avatarSrc, 'Ảnh đại diện')}
                className="relative size-20 shrink-0 cursor-zoom-in self-start overflow-hidden rounded-full border-4 border-white bg-slate-100 shadow-sm ring-1 ring-black/5 sm:size-26"
                aria-label="Xem ảnh đại diện"
              >
                <Image
                  src={avatarSrc}
                  alt="Ảnh đại diện"
                  fill
                  sizes="(min-width: 640px) 104px, 80px"
                  loading="lazy"
                  className="object-cover"
                />
              </button>

              <div className="min-w-0 space-y-1 pt-10">
                <h1 className="break-words text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
                  {fetchedUser.firstName} {fetchedUser.lastName}
                </h1>
                {!isBlocked && (typeof postCount === 'number' || typeof friendCount === 'number') && (
                  <div className="flex flex-wrap items-center gap-x-2 pt-1 text-sm text-slate-600">
                    {typeof postCount === 'number' && (
                      <span><strong className="font-semibold text-slate-900">{postCount.toLocaleString('vi-VN')}</strong> Bài đăng</span>
                    )}
                    {typeof postCount === 'number' && typeof friendCount === 'number' && <span aria-hidden="true">·</span>}
                    {typeof friendCount === 'number' && (
                      <Link href={`/profile/${userId}/friends`} className="rounded-sm hover:text-sky-700 hover:underline">
                        <strong className="font-semibold text-slate-900">{friendCount.toLocaleString('vi-VN')}</strong> Bạn bè
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isSelf ? (
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => profileModal.onOpen(userId as string)}
                  >
                    <PenBox className="mr-2 h-4 w-4" />
                    Chỉnh sửa
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon" variant="outline" className="h-9 w-9">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>

                    <DropdownMenuContent align="end" className="w-56">
                      <DropdownMenuItem
                        onClick={() => router.push('/settings/activity')}
                      >
                        Nhật ký hoạt động
                      </DropdownMenuItem>

                      <DropdownMenuItem
                        onClick={() =>
                          router.push('/settings/moderation-history')
                        }
                      >
                        Lịch sử kiểm duyệt
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ) : (
                <>
                  {!isBlocked && (
                    <Button
                      size="sm"
                      onClick={() =>
                        createConversation(
                          { isGroup: false, participants: [userId as string] },
                          {
                            onSuccess: (conv) => {
                              if (conv?._id) router.push(`/conversations/${conv._id}`);
                            },
                          }
                        )
                      }
                      disabled={isBusy}
                    >
                      <MessageCircle className="mr-2 h-4 w-4" />
                      Nhắn tin
                    </Button>
                  )}

                  {relationStatus === 'NONE' && (
                    <Button
                      size="sm"
                      className="bg-sky-500 text-white shadow-sm transition hover:bg-sky-600"
                      onClick={() => requestFriend(userId as string)}
                      disabled={isBusy}
                    >
                      <UserPlus className="mr-2 h-4 w-4" />
                      Kết bạn
                    </Button>
                  )}

                  {relationStatus === 'REQUESTED_OUT' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-slate-300 text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-border dark:text-muted-foreground dark:hover:bg-white/[0.08]"
                      onClick={() => cancelFriendRequest(userId as string)}
                      disabled={isBusy}
                    >
                      <X className="mr-1 h-4 w-4" />
                      Hủy lời mời
                    </Button>
                  )}

                  {relationStatus === 'REQUESTED_IN' && (
                    <>
                      <Button
                        size="sm"
                        className="bg-emerald-600 text-white shadow-sm transition hover:bg-emerald-700"
                        onClick={() => acceptFriendRequest(userId as string)}
                        disabled={isBusy}
                      >
                        <Check className="mr-1 h-4 w-4" />
                        Chấp nhận
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="rounded-full border-slate-300 text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-border dark:text-muted-foreground dark:hover:bg-white/[0.08]"
                        onClick={() => declineFriendRequest(userId as string)}
                        disabled={isBusy}
                      >
                        <X className="mr-1 h-4 w-4" />
                        Từ chối
                      </Button>
                    </>
                  )}

                  {relationStatus === 'FRIEND' && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => removeFriend(userId as string)}
                      disabled={isBusy}
                    >
                      <UserX className="mr-1 h-4 w-4" />
                      Hủy kết bạn
                    </Button>
                  )}

                  {relationStatus !== 'SELF' && (
                    <Button
                      size="sm"
                      variant={isBlocked ? 'secondary' : 'outline'}
                      className={
                        isBlocked
                          ? 'bg-amber-100 text-amber-800 shadow-sm hover:bg-amber-200'
                          : 'text-slate-700 shadow-sm transition hover:bg-slate-50 dark:text-muted-foreground dark:hover:bg-white/[0.08]'
                      }
                      onClick={() =>
                        isBlocked
                          ? unblockUser(userId as string)
                          : blockUser(userId as string)
                      }
                      disabled={isBusy}
                    >
                      {isBlocked ? (
                        <ShieldX className="mr-2 h-4 w-4" />
                      ) : (
                        <ShieldAlert className="mr-1 h-4 w-4" />
                      )}
                      {isBlocked ? 'Bỏ chặn' : 'Chặn'}
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
