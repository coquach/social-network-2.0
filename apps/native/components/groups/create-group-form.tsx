import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Image, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppKeyboardScrollView } from '~/components/ui/app-keyboard-scroll-view';

import { GROUP_CATEGORY_OPTIONS } from '@repo/shared';
import { useCreateGroup } from '@repo/shared/hooks';
import { CreateGroupInput, GroupCategory, GroupPrivacy, MediaType } from '@repo/shared/types';
import { AppAlert, type AppAlertVariant } from '~/components/ui/app-alert';
import { PrimaryButton, SecondaryButton } from '~/components/ui/app-button';

interface CreateGroupFormProps {
  onClose: () => void;
}

export const CreateGroupForm = ({ onClose }: CreateGroupFormProps) => {
  const insets = useSafeAreaInsets();
  const { mutate: createGroup, isPending } = useCreateGroup();
  const [formAlert, setFormAlert] = useState<{
    title: string;
    description?: string;
    variant: AppAlertVariant;
  } | null>(null);

  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState('');

  const descriptionRef = React.useRef<TextInput>(null);
  const rulesRef = React.useRef<TextInput>(null);

  const { control, handleSubmit, setValue } = useForm<CreateGroupInput>({
    defaultValues: {
      name: '',
      description: '',
      privacy: GroupPrivacy.PUBLIC,
      category: GroupCategory.OTHER,
      tags: [],
      rules: '',
    },
  });

  const handlePickImage = async (type: 'avatar' | 'coverImage') => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: type === 'avatar' ? [1, 1] : [16, 9],
      quality: 0.7,
    });

    if (!result.canceled) {
      const uri = result.assets[0].uri;
      const uploadable = {
        file: {
          uri,
          type: 'image/jpeg',
          name: type === 'avatar' ? 'avatar.jpg' : 'cover.jpg',
        },
        type: MediaType.IMAGE,
        previewUri: uri,
      };

      if (type === 'avatar') {
        setAvatarPreview(uri);
        (setValue as any)('uploadAvatar', uploadable);
      } else {
        setCoverPreview(uri);
        (setValue as any)('uploadCover', uploadable);
      }
    }
  };

  const onSubmit = (data: CreateGroupInput) => {
    if (!data.name) {
      setFormAlert({
        title: 'Thiếu thông tin',
        description: 'Vui lòng nhập tên nhóm.',
        variant: 'warning',
      });
      return;
    }

    createGroup(
      {
        ...data,
        category: data.category || GroupCategory.OTHER,
        tags: data.tags && data.tags.length > 0 ? data.tags : undefined,
      },
      {
      onSuccess: () => {
        setFormAlert({
          title: 'Tạo nhóm thành công',
          description: 'Nhóm của bạn đã được tạo.',
          variant: 'success',
        });
        setTimeout(() => {
          onClose();
        }, 1500);
      },
      onError: (error) => {
        setFormAlert({
          title: 'Không thể tạo nhóm',
          description: error.message || 'Đã có lỗi xảy ra. Vui lòng thử lại.',
          variant: 'danger',
        });
      },
    });
  };

  return (
    <View className="flex-1 bg-app-bg dark:bg-app-bg-dark">
      <View
        className="flex-row items-center justify-between border-b border-app-border px-5 pb-4 dark:border-app-border-dark"
        style={{ paddingTop: Math.max(insets.top, 16) }}
      >
        <TouchableOpacity
          testID="create-group-close-button"
          onPress={onClose}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="close" size={26} color="#64748b" />
        </TouchableOpacity>

        <Text className="text-lg font-bold text-app-fg dark:text-app-fg-dark">Tạo nhóm mới</Text>

        <TouchableOpacity
          testID="create-group-submit-button"
          onPress={handleSubmit(onSubmit)}
          disabled={isPending}
        >
          <Text className={`font-bold ${isPending ? 'text-app-muted-fg' : 'text-app-primary'}`}>Tạo</Text>
        </TouchableOpacity>
      </View>

      <AppKeyboardScrollView>
        <View className="gap-6 p-5">
          {formAlert ? (
            <AppAlert
              title={formAlert.title}
              description={formAlert.description}
              variant={formAlert.variant}
              onClose={() => setFormAlert(null)}
            />
          ) : null}

          <View className="mb-2">
            <Text className="text-sm leading-5 text-app-muted-fg dark:text-app-muted-fg-dark">
              Tạo một cộng đồng mới để kết nối mọi người, chia sẻ nội dung và tương tác trong hệ thống Sentimeta.
            </Text>
          </View>

          <View className="flex-row items-end gap-4">
            <View className="gap-2">
              <Text className="text-[11px] font-bold uppercase tracking-tighter text-app-muted-fg dark:text-app-muted-fg-dark">Ảnh đại diện</Text>
              <TouchableOpacity
                onPress={() => handlePickImage('avatar')}
                className="h-24 w-24 items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed border-app-border bg-app-surface dark:border-app-border-dark dark:bg-app-surface-dark"
              >
                {avatarPreview ? (
                  <Image source={{ uri: avatarPreview }} className="h-full w-full" />
                ) : (
                  <Ionicons name="camera-outline" size={28} color="#94a3b8" />
                )}
              </TouchableOpacity>
            </View>

            <View className="flex-1 gap-2">
              <Text className="text-[11px] font-bold uppercase tracking-tighter text-app-muted-fg dark:text-app-muted-fg-dark">Ảnh bìa nhóm</Text>
              <TouchableOpacity
                onPress={() => handlePickImage('coverImage')}
                className="h-24 items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed border-app-border bg-app-surface dark:border-app-border-dark dark:bg-app-surface-dark"
              >
                {coverPreview ? (
                  <Image source={{ uri: coverPreview }} className="h-full w-full" />
                ) : (
                  <Ionicons name="image-outline" size={28} color="#94a3b8" />
                )}
              </TouchableOpacity>
            </View>
          </View>

          <View className="gap-2">
            <View className="flex-row">
              <Text className="text-sm font-bold text-app-fg dark:text-app-fg-dark">Tên nhóm</Text>
              <Text className="ml-1 text-red-500">*</Text>
            </View>
            <Controller
              control={control}
              name="name"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  testID="create-group-name-input"
                  placeholder="Ví dụ: Lập trình .NET & NestJS Sentimeta"
                  placeholderTextColor="#94a3b8"
                  className="rounded-2xl border border-app-border bg-app-surface p-4 text-app-fg focus:border-app-primary dark:border-app-border-dark dark:bg-app-surface-dark dark:text-app-fg-dark dark:focus:border-app-primary-dark"
                  value={value}
                  onChangeText={onChange}
                  returnKeyType="next"
                  onSubmitEditing={() => descriptionRef.current?.focus()}
                  blurOnSubmit={false}
                />
              )}
            />
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold text-app-fg dark:text-app-fg-dark">Mô tả nhóm</Text>
            <Controller
              control={control}
              name="description"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  ref={descriptionRef}
                  placeholder="Giới thiệu ngắn gọn về mục đích của nhóm..."
                  placeholderTextColor="#94a3b8"
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  className="h-28 rounded-2xl border border-app-border bg-app-surface p-4 text-app-fg focus:border-app-primary dark:border-app-border-dark dark:bg-app-surface-dark dark:text-app-fg-dark dark:focus:border-app-primary-dark"
                  value={value}
                  onChangeText={onChange}
                  returnKeyType="next"
                  onSubmitEditing={() => rulesRef.current?.focus()}
                  blurOnSubmit={false}
                />
              )}
            />
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold text-app-fg dark:text-app-fg-dark">Chế độ riêng tư</Text>
            <Controller
              control={control}
              name="privacy"
              render={({ field: { onChange, value } }) => (
                <View className="flex-row gap-2">
                  {[
                    { label: 'Công khai', val: GroupPrivacy.PUBLIC, icon: 'earth-outline' },
                    { label: 'Riêng tư', val: GroupPrivacy.PRIVATE, icon: 'lock-closed-outline' },
                  ].map((item) => (
                    <TouchableOpacity
                      key={item.val}
                      onPress={() => onChange(item.val)}
                      className={`flex-1 flex-row items-center justify-center gap-2 rounded-2xl border p-4 ${
                        value === item.val
                          ? 'border-app-primary bg-app-primary/10'
                          : 'border-app-border bg-app-surface dark:border-app-border-dark dark:bg-app-surface-dark'
                      }`}
                    >
                      <Ionicons
                        name={item.icon as any}
                        size={18}
                        color={value === item.val ? '#0ea5e9' : '#94a3b8'}
                      />
                      <Text className={`font-bold ${value === item.val ? 'text-app-primary' : 'text-app-muted-fg'}`}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            />
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold text-app-fg dark:text-app-fg-dark">Danh mục nhóm</Text>
            <Controller
              control={control}
              name="category"
              render={({ field: { onChange, value } }) => (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {GROUP_CATEGORY_OPTIONS.map((opt) => {
                    const selected = (value || GroupCategory.OTHER) === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        onPress={() => onChange(opt.value)}
                        className={`rounded-full border px-3.5 py-2 ${
                          selected
                            ? 'border-app-primary bg-app-primary/10'
                            : 'border-app-border bg-app-surface dark:border-app-border-dark dark:bg-app-surface-dark'
                        }`}
                      >
                        <Text
                          className={`text-xs font-semibold ${
                            selected ? 'text-app-primary' : 'text-app-muted-fg dark:text-app-muted-fg-dark'
                          }`}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            />
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold text-app-fg dark:text-app-fg-dark">Thẻ chủ đề (Tùy chọn)</Text>
            <Controller
              control={control}
              name="tags"
              render={({ field: { onChange, value } }) => {
                const tags = value ?? [];
                const handleAddTag = () => {
                  const cleaned = tagDraft.trim().replace(/^#+/, '');
                  if (!cleaned || tags.length >= 15) return;
                  if (tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
                    setTagDraft('');
                    return;
                  }
                  onChange([...tags, cleaned.slice(0, 50)]);
                  setTagDraft('');
                };
                return (
                  <View className="gap-2">
                    <View className="flex-row items-center gap-2">
                      <TextInput
                        placeholder="Ví dụ: tâm lý, chia sẻ, chill..."
                        placeholderTextColor="#94a3b8"
                        className="h-12 flex-1 rounded-2xl border border-app-border bg-app-surface px-4 text-app-fg focus:border-app-primary dark:border-app-border-dark dark:bg-app-surface-dark dark:text-app-fg-dark dark:focus:border-app-primary-dark"
                        value={tagDraft}
                        onChangeText={setTagDraft}
                        returnKeyType="done"
                        onSubmitEditing={handleAddTag}
                      />
                      <TouchableOpacity
                        onPress={handleAddTag}
                        disabled={!tagDraft.trim() || tags.length >= 15}
                        className="h-12 items-center justify-center rounded-2xl bg-app-primary px-4 disabled:opacity-50"
                      >
                        <Text className="font-bold text-white">Thêm</Text>
                      </TouchableOpacity>
                    </View>
                    {tags.length > 0 && (
                      <View className="flex-row flex-wrap gap-1.5">
                        {tags.map((tag) => (
                          <TouchableOpacity
                            key={tag}
                            onPress={() => onChange(tags.filter((t) => t !== tag))}
                            className="flex-row items-center gap-1 rounded-full bg-slate-100 px-3 py-1 dark:bg-slate-800"
                          >
                            <Text className="text-xs font-medium text-slate-700 dark:text-slate-200">
                              #{tag}
                            </Text>
                            <Ionicons name="close" size={12} color="#64748b" />
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                    <Text className="text-[11px] text-app-muted-fg dark:text-app-muted-fg-dark">
                      Tối đa 15 thẻ ({tags.length}/15). Chạm vào thẻ để xóa.
                    </Text>
                  </View>
                );
              }}
            />
          </View>

          <View className="gap-2">
            <Text className="text-sm font-bold text-app-fg dark:text-app-fg-dark">Nội quy (Tùy chọn)</Text>
            <Controller
              control={control}
              name="rules"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  ref={rulesRef}
                  placeholder="Ví dụ: Không spam, tôn trọng các thành viên..."
                  placeholderTextColor="#94a3b8"
                  multiline
                  className="h-24 rounded-2xl border border-app-border bg-app-surface p-4 text-app-fg focus:border-app-primary dark:border-app-border-dark dark:bg-app-surface-dark dark:text-app-fg-dark dark:focus:border-app-primary-dark"
                  value={value}
                  onChangeText={onChange}
                  returnKeyType="done"
                  onSubmitEditing={handleSubmit(onSubmit)}
                />
              )}
            />
          </View>

          <View className="mb-12 mt-4 flex-row gap-3">
            <SecondaryButton
              label="Hủy bỏ"
              onPress={onClose}
              className="h-14 flex-1"
            />

            <PrimaryButton
              label={isPending ? 'Đang tạo nhóm...' : 'Xác nhận tạo'}
              onPress={handleSubmit(onSubmit)}
              disabled={isPending}
              loading={isPending}
              className="h-14 flex-[2]"
            />
          </View>
        </View>
      </AppKeyboardScrollView>
    </View>
  );
};
