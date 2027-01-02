import { Ionicons } from '@expo/vector-icons';
import { EmojiImage } from '~/components/ui/emoji-image';
import { useAuth } from '@clerk/expo';
import { useRouter } from 'expo-router';
import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { formatRelativeTime } from '~/utils/format-relative-time';
import { useUserSummary } from '@repo/shared';
import type {
  Audience,
  PostSnapshotDTO,
  SharePostSnapshotDTO,
  UserSnapshotDTO,
} from '@repo/shared';

import { usePostOptionsStore } from '~/store/use-post-options-store';

// ─── Props ─────────────────────────────────────────────

export interface PostHeaderProps {
  postId?: string;
  shareId?: string;
  data: PostSnapshotDTO | SharePostSnapshotDTO;
  author?: UserSnapshotDTO;
  createdAt: Date;
  audience: Audience;
  isShared?: boolean;
  showSettings?: boolean;
  compact?: boolean;
  showContentWarningBadge?: boolean;
}

// ─── Component ─────────────────────────────────────────

function PostHeaderComponent({
  postId,
  shareId,
  data,
  author: authorProp,
  createdAt,
  audience,
  isShared = false,
  showSettings = true,
  compact = false,
  showContentWarningBadge = false,
}: PostHeaderProps) {
  const { userId: currentUserId } = useAuth();
  const router = useRouter();
  const openPostOptions = usePostOptionsStore((s) => s.openPostOptions);

  // User
  const providedAuthor = data.user ?? authorProp;
  const shouldFetchAuthor = !providedAuthor && Boolean(data.userId);
  const { data: fetchedAuthor, isLoading: isAuthorQueryLoading } =
    useUserSummary(data.userId ?? '', { enabled: shouldFetchAuthor });
  const author = providedAuthor ?? fetchedAuthor;
  const isLoadingAuthor = shouldFetchAuthor && !author && isAuthorQueryLoading;

  const isOwner = currentUserId === data.userId;

  const createdText = React.useMemo(() => {
    const rel = formatRelativeTime(createdAt);
    return rel.replace(' ago', '');
  }, [createdAt]);

  const audienceInfo = React.useMemo(() => {
    if (audience === 'PUBLIC') return { icon: 'globe-outline' as const };
    if (audience === 'FRIENDS') return { icon: 'people-outline' as const };
    return { icon: 'lock-closed-outline' as const };
  }, [audience]);

  const emotionEmojis: Record<string, string> = {
    JOY: '😊',
    SADNESS: '😢',
    ANGER: '😡',
    FEAR: '😨',
    DISGUST: '🤢',
    SURPRISE: '😮',
    NEUTRAL: '😐',
  };

  const mainEmotion = React.useMemo(() => {
    if (isShared || !('mainEmotion' in data) || !data.mainEmotion) return null;

    return emotionEmojis[data.mainEmotion as string] ?? null;
  }, [data, isShared]);

  const secondaryEmotions = React.useMemo(() => {
    if (
      isShared ||
      !('secondaryEmotions' in data) ||
      !Array.isArray(data.secondaryEmotions)
    ) {
      return [];
    }

    const seen = new Set<string>();
    for (const emo of data.secondaryEmotions) {
      if (emo && emotionEmojis[emo as string]) seen.add(emo as string);
    }
    return [...seen].map((emo) => emotionEmojis[emo]!);
  }, [data, isShared]);

  const visibleSecondaryEmotions = secondaryEmotions.slice(0, 2);
  const extraEmotionCount = Math.max(
    0,
    secondaryEmotions.length - visibleSecondaryEmotions.length,
  );

  const group = React.useMemo(() => {
    if (isShared) return undefined;
    if ('group' in data) return data.group;
    return undefined;
  }, [data, isShared]);

  const displayName = React.useMemo(() => {
    const first = author?.firstName?.trim();
    const last = author?.lastName?.trim();
    return [first, last].filter(Boolean).join(' ') || 'Người dùng';
  }, [author?.firstName, author?.lastName]);

  const initials = React.useMemo(() => {
    const parts = displayName.split(' ').filter(Boolean);
    if (!parts.length) return 'U';
    if (parts.length === 1) return parts[0]!.slice(0, 1).toUpperCase();
    return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
  }, [displayName]);

  const goToUser = React.useCallback(() => {
    if (!data.userId) return;
    if (isOwner) {
      router.push(`/(main)/profile` as never);
    } else {
      router.push(`/(stack)/user/${data.userId}` as never);
    }
  }, [data.userId, isOwner, router]);

  const goToGroup = React.useCallback(() => {
    if (!group?.id) return;
    router.push(`/groups/${group.id}` as never);
  }, [group?.id, router]);

  const handleMenuPress = React.useCallback(() => {
    console.log('[PostHeader] Menu button pressed for post:', {
      postId,
      shareId,
      isShared,
    });
    openPostOptions({
      postId,
      shareId,
      isShared,
      isOwner,
    });
  }, [openPostOptions, postId, shareId, isShared, isOwner]);

  // ─── UI ──────────────────────────────────────────────

  return (
    <>
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-1 flex-row items-start gap-2">
          {/* Avatar */}
          <Pressable
            onPress={group ? goToGroup : goToUser}
            disabled={!group && (isLoadingAuthor || !data.userId)}
          >
            <View className={compact ? 'h-9 w-9' : 'h-11 w-11'}>
              {/* CASE 1: Có group */}
              {group ? (
                <>
                  {/* Group avatar */}
                  {group.avatarUrl ? (
                    <Image
                      source={{ uri: group.avatarUrl, cache: 'force-cache' }}
                      className="h-full w-full rounded-full border border-app-border"
                    />
                  ) : (
                    <View className="h-full w-full items-center justify-center rounded-full border border-app-border bg-app-surface">
                      <Text className="text-xs font-bold text-app-primary">
                        {group.name?.[0] ?? 'G'}
                      </Text>
                    </View>
                  )}

                  {/* User avatar overlay */}
                  <View className="absolute -bottom-1 -right-1 h-7 w-7 overflow-hidden rounded-full border border-white">
                    {isLoadingAuthor ? (
                      <View className="h-full w-full bg-app-border/60 dark:bg-app-border-dark/60 animate-pulse" />
                    ) : author?.avatarUrl ? (
                      <Image
                        source={{ uri: author.avatarUrl, cache: 'force-cache' }}
                        className="h-full w-full"
                      />
                    ) : (
                      <View className="h-full w-full items-center justify-center bg-app-primary/20">
                        <Text className="text-[9px] font-bold text-app-primary">
                          {initials}
                        </Text>
                      </View>
                    )}
                  </View>
                </>
              ) : isLoadingAuthor ? (
                <View className="h-full w-full rounded-full border border-app-border bg-app-border/60 dark:border-app-border-dark dark:bg-app-border-dark/60 animate-pulse" />
              ) : /* CASE 2: Không có group → show author full */
              author?.avatarUrl ? (
                <Image
                  source={{ uri: author.avatarUrl, cache: 'force-cache' }}
                  className="h-full w-full rounded-full border border-app-border"
                />
              ) : (
                <View className="h-full w-full items-center justify-center rounded-full border border-app-border bg-app-surface">
                  <Text className="text-xs font-bold text-app-primary">
                    {initials}
                  </Text>
                </View>
              )}
            </View>
          </Pressable>

          {/* Info */}
          <View className="flex-1 gap-1">
            <View className="flex-row flex-wrap items-center gap-x-1 gap-y-0.5">
              {isLoadingAuthor ? (
                <View
                  className={
                    compact
                      ? 'h-4 w-24 rounded-md bg-app-border/60 dark:bg-app-border-dark/60 animate-pulse'
                      : 'h-4 w-28 rounded-md bg-app-border/60 dark:bg-app-border-dark/60 animate-pulse'
                  }
                />
              ) : (
                <Pressable onPress={goToUser}>
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    className={
                      compact
                        ? 'max-w-45 text-[14px] font-semibold text-app-fg'
                        : 'max-w-50 text-[15px] font-semibold text-app-fg'
                    }
                  >
                    {displayName}
                  </Text>
                </Pressable>
              )}

              {isShared && (
                <Text className="text-[12px] text-app-muted-fg">
                  đã chia sẻ
                </Text>
              )}

              {group?.name && (
                <View className="flex-row min-w-0 items-center gap-1">
                  <Text className="text-[12px] text-app-muted-fg">trong</Text>

                  <Pressable onPress={goToGroup} className="max-w-40 shrink">
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      className="text-[14px] font-semibold text-app-fg"
                    >
                      {group.name}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            <View className="flex-row flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <Text className="text-[12px] text-app-muted-fg">
                {createdText}
              </Text>

              {showContentWarningBadge ? (
                <View className="rounded-full border border-amber-300/80 bg-amber-50 px-2 py-0.5 dark:border-amber-700/60 dark:bg-amber-950/40">
                  <Text className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                    ⚠ Lưu ý nội dung
                  </Text>
                </View>
              ) : null}

              <Text className="text-[12px] text-app-muted-fg">•</Text>

              <Ionicons name={audienceInfo.icon} size={11} color="#64748b" />

              <Text className="text-[12px] text-app-muted-fg">•</Text>

              {mainEmotion && <EmojiImage emoji={mainEmotion} size={14} />}

              {visibleSecondaryEmotions.length > 0 && (
                <View className="flex-row items-center gap-0.5">
                  {visibleSecondaryEmotions.map((emo, idx) => (
                    <EmojiImage key={idx} emoji={emo} size={13} />
                  ))}
                  {extraEmotionCount > 0 ? (
                    <Text className="text-[11px] text-app-muted-fg">
                      +{extraEmotionCount}
                    </Text>
                  ) : null}
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Menu Button */}
        {showSettings && (
          <Pressable
            testID="post-menu-button"
            onPress={handleMenuPress}
            className="h-9 w-9 items-center justify-center rounded-full bg-app-surface/70 active:opacity-70"
          >
            <Ionicons name="ellipsis-horizontal" size={19} color="#64748b" />
          </Pressable>
        )}
      </View>
    </>
  );
}

export const PostHeader = React.memo(PostHeaderComponent);
