import { getErrorMessage } from '@repo/shared';
import { useGroupSettings, useUpdateGroupSettings, useGroup, useGroupPermission } from '@repo/shared/hooks';
import { useLocalSearchParams } from 'expo-router';
import { Switch } from 'heroui-native/switch';
import { useToast } from 'heroui-native/toast';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';

import { GroupPermission } from '@repo/shared/types';
import { AppHeader } from '~/components/ui/app-header';
import { AppLoadingBlock } from '~/components/ui/app-loading';
import { AppTitle } from '~/components/ui/app-text';
import { AppToast } from '~/components/ui/app-toast';

export default function GroupSettingsScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const { toast } = useToast();
  const { data: group, isLoading: isGroupLoading } = useGroup(groupId ?? '');
  const { can } = useGroupPermission(group);

  const { data, isLoading, isError, error, refetch } = useGroupSettings(groupId ?? '');
  const { mutateAsync: updateSettings, isPending } = useUpdateGroupSettings();

  const [allowMemberInvite, setAllowMemberInvite] = React.useState(false);
  const [requiredPostApproval, setRequiredPostApproval] = React.useState(false);
  const [requireAdminApprovalToJoin, setRequireAdminApprovalToJoin] = React.useState(false);

  React.useEffect(() => {
    if (!data) return;
    setAllowMemberInvite(data.allowMemberInvite);
    setRequiredPostApproval(data.requiredPostApproval);
    setRequireAdminApprovalToJoin(Boolean(data.requireAdminApprovalToJoin));
  }, [data]);

  const onSave = React.useCallback(async () => {
    if (!groupId) return;
    try {
      await updateSettings({
        groupId,
        input: {
          allowMemberInvite,
          requiredPostApproval,
          requireAdminApprovalToJoin,
        },
      });
      toast.show({
        component: (toastProps) => (
          <AppToast
            toast={{
              title: 'Đã lưu cài đặt',
              message: 'Cài đặt nhóm đã được cập nhật.',
              variant: 'success',
            }}
            toastProps={toastProps}
          />
        ),
      });
    } catch (err) {
      toast.show({
        component: (toastProps) => (
          <AppToast
            toast={{
              title: 'Lưu cài đặt thất bại',
              message: getErrorMessage(err) || 'Không thể cập nhật cài đặt nhóm.',
              variant: 'error',
            }}
            toastProps={toastProps}
          />
        ),
      });
    }
  }, [
    allowMemberInvite,
    groupId,
    requireAdminApprovalToJoin,
    requiredPostApproval,
    toast,
    updateSettings,
  ]);

  if (isGroupLoading || isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-app-bg dark:bg-app-bg-dark">
        <AppLoadingBlock label="Đang tải cài đặt" />
      </View>
    );
  }

  if (!can(GroupPermission.UPDATE_GROUP_SETTINGS)) {
    return (
      <View className="flex-1 bg-app-bg dark:bg-app-bg-dark">
        <AppHeader title="Cài đặt nhóm" subtitle="Bạn không có quyền chỉnh sửa cài đặt" variant="bordered" />
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-center text-sm text-app-muted-fg dark:text-app-muted-fg-dark">
            Tài khoản của bạn không đủ quyền để cập nhật cài đặt nhóm.
          </Text>
        </View>
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View className="flex-1 items-center justify-center bg-app-bg px-6 dark:bg-app-bg-dark">
        <Text className="text-center text-sm text-red-500">
          {error instanceof Error ? error.message : 'Không thể tải cài đặt nhóm.'}
        </Text>
        <TouchableOpacity onPress={() => void refetch()} className="mt-3 rounded-xl bg-app-primary px-4 py-2">
          <Text className="font-semibold text-white">Thử lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const rowClass = 'mb-2 flex-row items-center justify-between rounded-2xl bg-app-surface px-4 py-3 dark:bg-app-surface-dark';

  return (
    <View className="flex-1 bg-app-bg dark:bg-app-bg-dark">
      <AppHeader title="Cài đặt nhóm" subtitle="Thiết lập quyền và kiểm duyệt" variant="bordered" />
      <View className="flex-1 px-4 pt-2">
        <AppTitle className="mb-3 text-2xl">Cài đặt nhóm</AppTitle>

        <View className={rowClass}>
          <View className="flex-1 pr-3">
            <Text className="text-sm font-semibold text-app-fg dark:text-app-fg-dark">Thành viên được mời người khác</Text>
          </View>
          <Switch
            testID="group-settings-invite-switch"
            isSelected={allowMemberInvite}
            onSelectedChange={setAllowMemberInvite}
          />
        </View>

        <View className={rowClass}>
          <View className="flex-1 pr-3">
            <Text className="text-sm font-semibold text-app-fg dark:text-app-fg-dark">Bài viết cần duyệt</Text>
          </View>
          <Switch
            testID="group-settings-approval-switch"
            isSelected={requiredPostApproval}
            onSelectedChange={setRequiredPostApproval}
          />
        </View>

        <View className={rowClass}>
          <View className="flex-1 pr-3">
            <Text className="text-sm font-semibold text-app-fg dark:text-app-fg-dark">
              Yêu cầu admin duyệt khi tham gia
            </Text>
          </View>
          <Switch
            testID="group-settings-join-approval-switch"
            isSelected={requireAdminApprovalToJoin}
            onSelectedChange={setRequireAdminApprovalToJoin}
          />
        </View>



        <TouchableOpacity
          testID="group-settings-save-button"
          disabled={isPending}
          onPress={() => void onSave()}
          className="mt-4 items-center rounded-2xl bg-app-primary py-3 disabled:opacity-60"
        >
          <Text className="font-semibold text-white">{isPending ? 'Đang lưu...' : 'Lưu thay đổi'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

