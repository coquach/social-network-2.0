import { Ionicons } from '@expo/vector-icons';
import { getGroupCategoryLabel } from '@repo/shared';
import { useRouter } from 'expo-router';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { GroupAvatarImage, GroupCoverImage } from '~/components/groups/group-media';

import { GroupDTO, GroupPrivacy, MembershipStatus } from '@repo/shared/types';

interface GroupCardProps {
  group: GroupDTO;
}

export const GroupCard = ({ group }: GroupCardProps) => {
  const router = useRouter();

  const getStatusConfig = (status?: MembershipStatus) => {
    switch (status) {
      case MembershipStatus.MEMBER:
        return { label: 'Đã tham gia', color: '#16a34a', icon: 'checkmark-circle' as const };
      case MembershipStatus.PENDING_APPROVAL:
        return { label: 'Chờ duyệt', color: '#d97706', icon: 'time' as const };
      case MembershipStatus.INVITED:
        return { label: 'Được mời', color: '#0284c7', icon: 'mail' as const };
      default:
        return { label: 'Tham gia', color: '#0284c7', icon: 'add' as const };
    }
  };

  const statusConfig = getStatusConfig(group.membershipStatus);
  const categoryLabel = getGroupCategoryLabel(group.category);
  const tags = group.tags?.filter(Boolean).slice(0, 3) ?? [];
  const reasons = group.recommendationReasons?.filter(Boolean) ?? [];
  const friendMemberCount = group.friendMemberCount ?? 0;

  return (
    <TouchableOpacity activeOpacity={0.9} onPress={() => router.push(`/(main)/groups/${group.id}`)}>
      <View className="mb-4 overflow-hidden rounded-3xl border border-app-border bg-app-surface dark:border-app-border-dark dark:bg-app-surface-dark">
        <View className="h-24 w-full bg-slate-100 dark:bg-slate-800">
          <GroupCoverImage
            uri={group.coverImageUrl}
            groupId={group.id}
            groupName={group.name}
          />
        </View>

        <View className="px-4 pb-4">
          <View className="-mt-8 h-16 w-16 overflow-hidden rounded-2xl border-4 border-white bg-white shadow-sm dark:border-slate-900 dark:bg-slate-900">
            <GroupAvatarImage
              uri={group.avatarUrl}
              groupId={group.id}
              groupName={group.name}
              textClassName="text-xl"
              iconSize={26}
            />
          </View>

          <View className="mt-2 flex-row items-start justify-between">
            <View className="mr-2 flex-1">
              <Text className="text-xl font-bold text-app-fg dark:text-app-fg-dark" numberOfLines={1}>
                {group.name}
              </Text>

              <View className="mt-1 flex-row items-center gap-2">
                <View className="flex-row items-center rounded-full bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                  <Ionicons
                    name={group.privacy === GroupPrivacy.PUBLIC ? 'earth-outline' : 'lock-closed-outline'}
                    size={12}
                    color="#64748b"
                  />
                  <Text className="ml-1 text-[10px] font-medium text-app-muted-fg dark:text-app-muted-fg-dark">
                    {group.privacy === GroupPrivacy.PUBLIC ? 'Công khai' : 'Riêng tư'}
                  </Text>
                </View>

                <Text className="text-xs text-app-muted-fg dark:text-app-muted-fg-dark">• {group.members} thành viên</Text>
              </View>
            </View>

            <View className="flex-row items-center rounded-xl bg-slate-100 px-3 py-2 dark:bg-slate-800">
              <Ionicons name={statusConfig.icon} size={16} color={statusConfig.color} />
              <Text className="ml-1 text-xs font-semibold" style={{ color: statusConfig.color }}>
                {statusConfig.label}
              </Text>
            </View>
          </View>

          {reasons.length > 0 ? (
            <View className="mt-3 flex-row flex-wrap gap-1.5">
              {reasons.slice(0, 2).map((reason) => {
                const isSupportive =
                  reason === 'Không gian chia sẻ & hỗ trợ tinh thần';
                return (
                  <View
                    key={reason}
                    className={`flex-row items-center gap-1 rounded-full border px-2.5 py-0.5 ${
                      isSupportive
                        ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/40'
                        : 'border-violet-200 bg-violet-50 dark:border-violet-800/60 dark:bg-violet-950/40'
                    }`}
                  >
                    <Ionicons
                      name={isSupportive ? 'heart-outline' : 'sparkles-outline'}
                      size={12}
                      color={isSupportive ? '#047857' : '#6d28d9'}
                    />
                    <Text
                      className={`text-[11px] font-semibold ${
                        isSupportive
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-violet-700 dark:text-violet-300'
                      }`}
                    >
                      {reason}
                    </Text>
                  </View>
                );
              })}
            </View>
          ) : null}

          {categoryLabel ? (
            <View className="mt-2 flex-row items-center gap-1">
              <Ionicons name="pricetag-outline" size={12} color="#0284c7" />
              <Text className="text-xs font-medium text-sky-700 dark:text-sky-400">
                {categoryLabel}
              </Text>
            </View>
          ) : null}

          {group.description ? (
            <Text className="mt-2 text-sm text-slate-500 dark:text-slate-400" numberOfLines={2}>
              {group.description}
            </Text>
          ) : null}

          {tags.length > 0 ? (
            <View className="mt-2.5 flex-row flex-wrap gap-1.5">
              {tags.map((tag) => (
                <View
                  key={tag}
                  className="rounded-md bg-slate-100 px-2 py-0.5 dark:bg-slate-800"
                >
                  <Text className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    #{tag}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {friendMemberCount > 0 ? (
            <Text className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              {friendMemberCount} bạn bè đang tham gia
            </Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
};
