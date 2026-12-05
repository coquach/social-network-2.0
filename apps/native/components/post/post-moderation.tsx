import { useAuth } from '@clerk/expo';
import { Ionicons } from '@expo/vector-icons';
import { useAssistantStore, useCreateConversation } from '@repo/shared';
import { useRouter } from 'expo-router';
import React from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

interface NativePostSupportBannerProps {
  postId: string;
  authorId: string;
}

export function NativePostSupportBanner({
  postId,
  authorId,
}: NativePostSupportBannerProps) {
  const { userId } = useAuth();
  const router = useRouter();
  const openWithProactiveContext = useAssistantStore(
    (s) => s.openWithProactiveContext,
  );
  const { mutateAsync: createConversation, isPending } =
    useCreateConversation();

  const isAuthor = Boolean(userId && userId === authorId);

  const handleOpenAssistant = React.useCallback(() => {
    openWithProactiveContext({
      interventionId: `post-support-${postId}`,
      promptContext:
        'Người dùng vừa đăng một bài viết có dấu hiệu cần hỗ trợ tâm lý. Hãy lắng nghe nhẹ nhàng, đồng cảm và hỗ trợ họ an toàn.',
    });
  }, [openWithProactiveContext, postId]);

  const handleCallHotline = React.useCallback((phoneNumber: string) => {
    void Linking.openURL(`tel:${phoneNumber}`).catch((err) => {
      console.warn('[NativePostSupportBanner] Failed to open tel link:', err);
    });
  }, []);

  const handleMessageAuthor = React.useCallback(async () => {
    if (!authorId || isPending) return;
    try {
      const conversation = await createConversation({
        isGroup: false,
        participants: [authorId],
      });
      router.push(`/chat/${conversation._id}` as never);
    } catch (error) {
      console.warn('[NativePostSupportBanner] Failed to open chat:', error);
    }
  }, [authorId, createConversation, isPending, router]);

  return (
    <View className="mt-2.5 mb-1.5 overflow-hidden rounded-2xl border border-indigo-200/80 bg-indigo-50/90 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/40">
      <View className="flex-row items-start gap-2.5">
        <View className="mt-0.5 h-8 w-8 items-center justify-center rounded-full bg-indigo-500/15">
          <Ionicons name="heart" size={16} color="#6366f1" />
        </View>
        <View className="flex-1 gap-2">
          {isAuthor ? (
            <>
              <Text className="text-xs leading-5 text-slate-700 dark:text-slate-200">
                Bạn không đơn độc. Nếu đang cảm thấy áp lực hay mệt mỏi, hãy thử
                chia sẻ cùng Trợ lý AI hoặc gọi tổng đài hỗ trợ miễn phí.
              </Text>
              <View className="flex-row flex-wrap items-center gap-2">
                <Pressable
                  onPress={handleOpenAssistant}
                  className="flex-row items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 active:opacity-80"
                >
                  <Ionicons name="sparkles" size={13} color="#ffffff" />
                  <Text className="text-xs font-semibold text-white">
                    Trò chuyện cùng Trợ lý AI
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => handleCallHotline('111')}
                  className="flex-row items-center gap-1 rounded-xl border border-indigo-200 bg-white/90 px-2.5 py-1.5 active:opacity-80 dark:border-indigo-800 dark:bg-slate-900/70"
                >
                  <Ionicons name="call-outline" size={12} color="#4f46e5" />
                  <Text className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    111
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => handleCallHotline('1900599830')}
                  className="flex-row items-center gap-1 rounded-xl border border-indigo-200 bg-white/90 px-2.5 py-1.5 active:opacity-80 dark:border-indigo-800 dark:bg-slate-900/70"
                >
                  <Ionicons name="call-outline" size={12} color="#4f46e5" />
                  <Text className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    1900 599 830
                  </Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text className="text-xs leading-5 text-slate-700 dark:text-slate-200">
                Bạn của bạn có thể đang gặp khó khăn. Một lời hỏi thăm lúc này
                có thể mang lại rất nhiều động viên.
              </Text>
              <Pressable
                disabled={isPending}
                onPress={() => void handleMessageAuthor()}
                className={`flex-row items-center self-start gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 active:opacity-80 ${
                  isPending ? 'opacity-60' : ''
                }`}
              >
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={13}
                  color="#ffffff"
                />
                <Text className="text-xs font-semibold text-white">
                  {isPending ? 'Đang mở...' : 'Nhắn tin hỏi thăm'}
                </Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

interface NativePostWarningNoticeProps {
  authorId: string;
  hasWarning?: boolean;
  warningReason?: string;
  needsMentalSupport?: boolean;
  moderationAction?: string;
}

export function NativePostWarningNotice({
  authorId,
  hasWarning,
  warningReason,
  needsMentalSupport,
  moderationAction,
}: NativePostWarningNoticeProps) {
  const { userId } = useAuth();

  const shouldShowWarning = Boolean(
    (moderationAction === 'ALLOW_WITH_WARNING' || hasWarning) &&
      !needsMentalSupport &&
      moderationAction !== 'ALLOW_WITH_SUPPORT',
  );

  if (!shouldShowWarning) {
    return null;
  }

  const isAuthor = Boolean(userId && userId === authorId);

  if (isAuthor) {
    return (
      <View className="mt-2.5 mb-1 flex-row items-start gap-2 overflow-hidden rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-800/60 dark:bg-amber-950/30">
        <Ionicons
          name="warning-outline"
          size={16}
          color="#d97706"
          style={{ marginTop: 1 }}
        />
        <Text className="flex-1 text-xs leading-5 text-amber-800 dark:text-amber-200">
          <Text className="font-semibold">Lưu ý quy chuẩn: </Text>
          {warningReason?.trim() || 'Nội dung có thể chứa ngôn từ cần lưu ý.'}
        </Text>
      </View>
    );
  }

  return (
    <View className="mt-2.5 mb-1 flex-row items-center gap-2 overflow-hidden rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-800/60 dark:bg-amber-950/30">
      <Ionicons name="warning-outline" size={16} color="#d97706" />
      <Text className="flex-1 text-xs font-medium leading-5 text-amber-800 dark:text-amber-200">
        Có ngôn từ nhạy cảm
      </Text>
    </View>
  );
}
