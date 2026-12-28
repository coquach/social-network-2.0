import { useUserSummary } from '@repo/shared/hooks';
import type { ImageSourcePropType } from 'react-native';

const defaultAvatar: ImageSourcePropType = require('~/assets/images/placeholder.png');

type GroupAdminUser = {
  userId?: string | number | null;
  name?: string | null;
  avatarUrl?: string | null;
};

export function useGroupAdminUser({ userId, name, avatarUrl }: GroupAdminUser) {
  const id = String(userId ?? '').trim();
  const providedName = name?.trim();
  const providedAvatar = avatarUrl?.trim();
  const { data: profile } = useUserSummary(id, {
    enabled: !providedName || !providedAvatar,
  });

  const profileName = [profile?.firstName?.trim(), profile?.lastName?.trim()]
    .filter(Boolean)
    .join(' ');
  const resolvedAvatar = providedAvatar || profile?.avatarUrl?.trim();

  return {
    displayName: providedName || profileName || 'Thành viên',
    avatarSource: resolvedAvatar ? { uri: resolvedAvatar } : defaultAvatar,
  };
}
