'use client';

import { CalendarDays, Globe, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { HiMiniUserGroup } from 'react-icons/hi2';
import { IoMdSettings } from 'react-icons/io';
import { toast } from 'sonner';

import { GroupAvatarImage, GroupCoverImage } from '@/components/group-media';
import { Button } from '@/components/ui/button';
import { useGroupPermissionContext } from '@/contexts/group-permission-context';
import { useImageViewerModal } from '@/store/use-image-viewer-modal';
import { GroupPermission } from '@repo/shared/types/enums';
import { GroupRole } from '@repo/shared/types/enums';
import { format as formatDate } from 'date-fns';
import { MembershipStatus, getGroupCategoryLabel } from '@repo/shared';

// shadcn ui
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

// import các api group (chỉnh path cho đúng với file của bạn)
import {
  useDeleteGroup,
  useLeaveGroup,
  useRequestToJoinGroup,
} from '@repo/shared';
import { FaKey } from 'react-icons/fa';
import { LuSettings2 } from 'react-icons/lu';
import { MdDeleteForever } from 'react-icons/md';
import { RiLogoutBoxLine } from 'react-icons/ri';
import { TbMessageReportFilled } from 'react-icons/tb';
import { GroupInviteDialog } from './invite-friend-modal';
import { ManageGroupDialog } from './manage-group-modal';
import { GroupReportDialog } from './report-modal';

export const GroupHeader = () => {
  const { group, role, can } = useGroupPermissionContext();
  const router = useRouter();
  const { onOpen: openImageViewer } = useImageViewerModal();

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const coverImageUrl = group?.coverImageUrl;

  const formattedCreatedAt = useMemo(() => {
    if (!group?.createdAt) return null;
    return formatDate(new Date(group.createdAt), 'dd/MM/yyyy');
  }, [group?.createdAt]);

  const groupId = group?.id ?? '';
  const { mutateAsync: joinGroup, isPending: isJoining } =
    useRequestToJoinGroup();
  const { mutateAsync: leaveGroupMutate, isPending: isLeaving } =
    useLeaveGroup();
  const { mutateAsync: deleteGroupMutate, isPending: isDeleting } =
    useDeleteGroup();

  if (!group) return null;

  const isPublic = group.privacy === 'PUBLIC';
  const isPrivate = group.privacy === 'PRIVATE';

  const membershipStatus =
    group.membershipStatus ??
    (role ? MembershipStatus.MEMBER : MembershipStatus.NONE);
  const isMember = membershipStatus === MembershipStatus.MEMBER || !!role;
  const canInviteFriends =
    (group.groupSetting?.allowMemberInvite ?? false) ||
    can(GroupPermission.INVITE_MEMBERS);
  const isOwner = role === GroupRole.OWNER;

  const handleJoinGroup = async () => {
    const promise = joinGroup(groupId);
    toast.promise(promise, {
      loading: 'Đang gửi yêu cầu tham gia nhóm...',
    });
    try {
      await promise;
      router.refresh();
    } catch {}
  };

  const handleLeaveGroup = async () => {
    const promise = leaveGroupMutate(groupId);
    toast.promise(promise, {
      loading: 'Đang rời nhóm...',
    });
    try {
      await promise;
      router.refresh();
    } catch {}
  };

  const handleDeleteGroup = async () => {
    const promise = deleteGroupMutate(groupId);
    toast.promise(promise, {
      loading: 'Đang xóa nhóm...',
    });
    try {
      await promise;
      setDeleteOpen(false);
      router.replace('/groups');
    } catch {}
  };

  return (
    <div className="w-full">
      <div className="relative">
        {/* Cover */}
        <div className="relative h-70 w-full border-b not-dark:border-slate-200 not-dark:bg-slate-100 dark:bg-muted dark:border-border">
          <GroupCoverImage
            uri={coverImageUrl}
            groupId={group.id}
            groupName={group.name}
            iconSize={72}
          />
          {coverImageUrl && (
            <button
              type="button"
              onClick={() => openImageViewer(coverImageUrl, 'Ảnh bìa')}
              className="absolute inset-0 cursor-zoom-in"
              aria-label="Xem ảnh bìa"
            />
          )}
        </div>

        {/* Content */}
        <div className="relative px-6 pb-6 md:px-8">
          <div className="mt-3 sm:-mt-9 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="flex items-end gap-4">
              <button
                type="button"
                disabled={!group.avatarUrl}
                onClick={() => {
                  if (group.avatarUrl) {
                    openImageViewer(group.avatarUrl, 'Ảnh đại diện');
                  }
                }}
                className={`relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-4 border-white not-dark:bg-slate-100 shadow-md ring-1 ring-black/5 dark:border-card dark:bg-muted dark:ring-white/10 sm:h-26 sm:w-26 ${
                  group.avatarUrl ? 'cursor-zoom-in' : 'cursor-default'
                }`}
                aria-label="Xem ảnh đại diện"
              >
                <GroupAvatarImage
                  uri={group.avatarUrl}
                  groupId={group.id}
                  groupName={group.name}
                  textClassName="text-3xl"
                  iconSize={36}
                />
              </button>

              <div className="space-y-1 pb-1 pt-2 sm:pt-0">
                <h1 className="text-2xl font-semibold not-dark:text-slate-900 md:text-3xl dark:text-foreground">
                  {group.name}
                </h1>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs not-dark:text-slate-500 dark:text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    {isPublic && <Globe className="h-4 w-4" />}
                    {isPrivate && <Lock className="h-4 w-4" />}
                    {isPublic
                      ? 'Công khai'
                      : isPrivate
                      ? 'Riêng tư'
                      : 'Không rõ'}
                  </span>

                  <span className="flex items-center gap-1.5">
                    <HiMiniUserGroup className="h-4 w-4" />
                    {group.members ?? 0} thành viên
                  </span>

                  {formattedCreatedAt && (
                    <span className="flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4" />
                      Lập vào {formattedCreatedAt}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Mời bạn bè: chỉ cho member trở lên */}
              {isMember && canInviteFriends && <GroupInviteDialog />}

              {/* Join / Joined */}
              {membershipStatus === MembershipStatus.NONE ? (
                <Button onClick={handleJoinGroup} disabled={isJoining}>
                  {isJoining ? 'Đang gửi yêu cầu...' : 'Tham gia nhóm'}
                </Button>
              ) : membershipStatus === MembershipStatus.INVITED ? (
                <Button variant="outline" disabled className="cursor-default">
                  Đã được mời
                </Button>
              ) : membershipStatus === MembershipStatus.PENDING_APPROVAL ? (
                <Button variant="outline" disabled className="cursor-default">
                  Đang chờ duyệt
                </Button>
              ) : membershipStatus === MembershipStatus.BANNED ? (
                <Button variant="outline" disabled className="cursor-default">
                  Đã bị cấm
                </Button>
              ) : isOwner ? (
                <Button variant="outline" disabled className="cursor-default">
                  <FaKey />
                  Chủ nhóm
                </Button>
              ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline">
                      <HiMiniUserGroup className="mr-1.5 h-4 w-4" />
                      Đã tham gia
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-300"
                      onClick={handleLeaveGroup}
                      disabled={isLeaving} // tùy rule: owner có được rời nhóm không?
                    >
                      <RiLogoutBoxLine className="text-red-600 dark:text-red-400" />
                      {isLeaving ? 'Đang rời nhóm...' : 'Rời nhóm'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {/* Settings dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary" size="icon">
                    <IoMdSettings className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="cursor-pointer">
                  <DropdownMenuItem
                    className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-300"
                    onClick={() => setReportOpen(true)}
                  >
                    <TbMessageReportFilled className="text-rose-600 dark:text-rose-400" />
                    Báo cáo nhóm
                  </DropdownMenuItem>
                  {can(GroupPermission.VIEW_SETTINGS) && (
                    <DropdownMenuItem onClick={() => setManageOpen(true)}>
                      <LuSettings2 />
                      Quản lý cài đặt nhóm
                    </DropdownMenuItem>
                  )}
                  {isOwner && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-300"
                        onClick={() => setDeleteOpen(true)}
                      >
                        <MdDeleteForever className="text-red-600 dark:text-red-400" />
                        Xóa nhóm
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <div className="mt-4 px-4 py-3 space-y-2.5">
            <p className="text-sm leading-relaxed not-dark:text-slate-600 dark:text-muted-foreground">
              {group.description || 'Chưa có mô tả'}
            </p>
            {(group.category || (group.tags && group.tags.length > 0)) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {group.category && (
                  <span className="inline-flex items-center rounded-full border not-dark:border-sky-200 not-dark:bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-700 dark:bg-sky-500/15 dark:border-sky-400/30 dark:text-sky-300">
                    {getGroupCategoryLabel(group.category)}
                  </span>
                )}
                {group.tags?.filter(Boolean).map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center rounded-full not-dark:bg-slate-100 px-2.5 py-0.5 text-xs font-medium not-dark:text-slate-600 dark:bg-muted dark:text-muted-foreground"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* AlertDialog xác nhận xóa nhóm */}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Bạn có chắc chắn muốn xóa nhóm?</AlertDialogTitle>
            <AlertDialogDescription>
              Hành động này không thể hoàn tác. Tất cả bài viết, thành viên và
              dữ liệu liên quan đến nhóm <b>{group.name}</b> sẽ bị xóa vĩnh
              viễn.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteGroup}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700"
            >
              {isDeleting ? 'Đang xóa...' : 'Xóa nhóm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ManageGroupDialog open={manageOpen} onOpenChange={setManageOpen} />
      <GroupReportDialog open={reportOpen} onOpenChange={setReportOpen} />
    </div>
  );
};
