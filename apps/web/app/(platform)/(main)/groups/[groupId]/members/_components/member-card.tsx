import { AvatarWithStatus } from '@/components/avatar';
import { cn } from '@/lib/utils';
import { GroupRole } from '@repo/shared/types/enums';
import { GroupMemberDTO } from '@repo/shared';

type MemberCardProps = {
  member: GroupMemberDTO;
};

export const MemberCard = ({ member }: MemberCardProps) => {
  let roleTag: string | null = null;
  switch (member.role) {
    case GroupRole.OWNER:
      roleTag = 'Chủ nhóm';
      break;
    case GroupRole.ADMIN:
      roleTag = 'Quản trị viên';
      break;
    case GroupRole.MODERATOR:
      roleTag = 'Người kiểm duyệt';
      break;
    default:
      roleTag = null;
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border not-dark:border-sky-100 not-dark:bg-white/95 p-3 shadow-sm hover:border-sky-300 hover:bg-sky-50 transition-colors cursor-pointer dark:bg-card dark:border-border dark:hover:border-sky-400/40 dark:hover:bg-sky-500/15">
      {/* Avatar + tên + status online/offline dùng component của bạn */}
      <AvatarWithStatus userId={member.userId} size="large" hasBorder />

      {/* Tag role / quyền ở bên phải */}
      {roleTag && (
        <span
          className={cn(
            'whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold border',
            member.role === GroupRole.OWNER &&
              'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/30',
            member.role === GroupRole.ADMIN &&
              'not-dark:bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/30',
            member.role === GroupRole.MODERATOR &&
              'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/30'
          )}
        >
          {roleTag}
        </span>
      )}
    </div>
  );
};
