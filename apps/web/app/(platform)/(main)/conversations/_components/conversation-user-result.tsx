'use client';

import { UserDTO } from '@repo/shared';
import { AvatarWithStatus } from '@/components/avatar';

export function ConversationUserResult({
  user,
  onPick,
  disabled = false,
}: {
  user: UserDTO;
  onPick: (u: UserDTO) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onPick(user)}
      className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-slate-100 disabled:opacity-60 disabled:cursor-not-allowed transition text-left dark:hover:bg-white/[0.08]"
      aria-label={`Mở trò chuyện với ${user.firstName} ${user.lastName}`}
    >
      <AvatarWithStatus userId={user.id} />
    </button>
  );
}
