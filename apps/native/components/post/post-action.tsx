import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from '@clerk/expo';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';

import {
  ReactionType,
  RootType,
  TargetType,
  useReact,
  useDisReact,
  useShareBottomSheetStore,
} from '@repo/shared';

import { ReactionPicker, ReactionOption } from '../modals/reaction-picker';
import { EmojiImage } from '~/components/ui/emoji-image';
import { appThemeColors } from '~/constants/theme';
import { useAppTheme } from '~/providers/theme-provider';
import { useRouter } from 'expo-router';

interface PostActionProps {
  reactType?: ReactionType;
  rootType: RootType;
  rootId: string;
  data: any;
  isShare?: boolean;
  onPressComment?: () => void;
}

export const PostAction = React.memo(function PostAction({
  reactType,
  rootType,
  rootId,
  data,
  isShare = false,
  onPressComment,
}: PostActionProps) {
  /** ===================== THEME & AUTH ===================== */
  const { userId } = useAuth();
  const { resolvedTheme } = useAppTheme();
  const colors = appThemeColors[resolvedTheme];

  /** ===================== TARGET ===================== */
  const targetType: TargetType = useMemo(() => {
    return rootType === RootType.POST ? TargetType.POST : TargetType.SHARE;
  }, [rootType]);

  /** ===================== MUTATIONS ===================== */
  const { mutateAsync: react } = useReact();
  const { mutateAsync: disReact } = useDisReact();

  /** ===================== STATE ===================== */
  const [selectedReaction, setSelectedReaction] = useState<
    ReactionType | undefined
  >(reactType);

  const [pickerOpen, setPickerOpen] = useState(false);

  const actionRowRef = useRef<View>(null);
  const [pickerAnchorY, setPickerAnchorY] = useState<number>();

  /** ===================== SYNC PROP ===================== */
  useEffect(() => {
    setSelectedReaction(reactType);
  }, [reactType, rootId]);

  /** ===================== REACTION OPTIONS ===================== */
  const reactionOptions: ReactionOption[] = useMemo(
    () => [
      { type: ReactionType.LIKE, emoji: '👍', label: 'Thích' },
      { type: ReactionType.LOVE, emoji: '❤️', label: 'Yêu thích' },
      { type: ReactionType.HAHA, emoji: '😆', label: 'Haha' },
      { type: ReactionType.WOW, emoji: '😮', label: 'Wow' },
      { type: ReactionType.SAD, emoji: '😢', label: 'Buồn' },
      { type: ReactionType.ANGRY, emoji: '😡', label: 'Phẫn nộ' },
    ],
    [],
  );

  /** ===================== CORE LOGIC ===================== */
  const commitReaction = useCallback(
    async (next?: ReactionType) => {
      const prev = selectedReaction;

      // optimistic UI
      setSelectedReaction(next);

      try {
        if (!next) {
          await disReact({
            targetId: rootId,
            targetType,
          });
        } else {
          await react({
            targetId: rootId,
            targetType,
            reactionType: next,
          });
        }
      } catch (e) {
        console.error('Reaction failed:', e);
        setSelectedReaction(prev); // rollback nếu fail
      }
    },
    [selectedReaction, disReact, react, rootId, targetType],
  );

  /** ===================== QUICK LIKE ===================== */
  const handleQuickReact = useCallback(() => {
    const next = selectedReaction ? undefined : ReactionType.LIKE;
    commitReaction(next);
  }, [commitReaction, selectedReaction]);

  /** ===================== PICK FROM PICKER ===================== */
  const handleSelectReaction = useCallback(
    (reaction: ReactionType) => {
      setPickerOpen(false);

      const isSame = selectedReaction === reaction;
      const next = isSame ? undefined : reaction;

      commitReaction(next);
    },
    [commitReaction, selectedReaction],
  );

  /** ===================== OPEN PICKER ===================== */
  const openReactionPicker = useCallback(() => {
    if (!actionRowRef.current) {
      setPickerOpen(true);
      return;
    }

    actionRowRef.current.measureInWindow((_x, y, _w, h) => {
      setPickerAnchorY(y + h / 2);
      setPickerOpen(true);
    });
  }, []);

  /** ===================== SHARE ===================== */
  const resolvedPostId = useMemo(() => {
    if (rootType === RootType.POST) return data?.postId;
    return data?.post?.postId;
  }, [data, rootType]);

  const isOwnPost = Boolean(userId && data?.userId && userId === data.userId);

  /** ===================== UI ===================== */
  const selected = reactionOptions.find((r) => r.type === selectedReaction);

  const router = useRouter();

  const handleCommentPress = useCallback(() => {
    if (!rootId) return;

    if (onPressComment) {
      onPressComment();
      return;
    }

    router.push(`/posts/${rootId}?isCommentPressed=true`);
  }, [onPressComment, rootId, router]);

  return (
    <View className="relative border-t border-app-border/50 pt-2">
      {/* Lazy mount overlays to keep feed row render light */}
      {pickerOpen && (
        <ReactionPicker
          open={pickerOpen}
          anchorY={pickerAnchorY}
          options={reactionOptions}
          onSelectReaction={handleSelectReaction}
          onClose={() => setPickerOpen(false)}
        />
      )}

      <View ref={actionRowRef} className="flex-row items-stretch gap-1">
        {/* LIKE */}
        <Pressable
          testID="post-react-button"
          className="min-h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-full bg-transparent px-1 py-2 active:opacity-70 active:scale-[0.98]"
          onPress={handleQuickReact}
          onLongPress={openReactionPicker}
        >
          {selected ? (
            <EmojiImage emoji={selected.emoji} size={18} />
          ) : (
            <Ionicons
              name="thumbs-up-outline"
              size={18}
              color={colors.mutedForeground}
            />
          )}
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.1}
            className={
              selected
                ? 'shrink text-[12px] font-semibold text-app-primary dark:text-app-primary-dark'
                : 'shrink text-[12px] font-semibold text-app-fg dark:text-app-fg-dark'
            }
          >
            {selected?.label ?? 'Thích'}
          </Text>
        </Pressable>

        {/* COMMENT */}
        <Pressable
          testID="post-comment-button"
          className="min-h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-full bg-transparent px-1 py-2 active:opacity-70 active:scale-[0.98]"
          onPress={handleCommentPress}
        >
          <Ionicons
            name="chatbubble-outline"
            size={18}
            color={colors.mutedForeground}
          />
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.1}
            className="shrink text-[12px] font-semibold text-app-fg dark:text-app-fg-dark"
          >
            Bình luận
          </Text>
        </Pressable>

        {/* SHARE */}
        {isShare && rootType === RootType.POST && !isOwnPost && (
          <Pressable
            className="min-h-10 flex-1 flex-row items-center justify-center gap-1.5 rounded-full bg-transparent px-1 py-2 active:opacity-70 active:scale-[0.98]"
            onPress={() => {
              if (!resolvedPostId) return;
              useShareBottomSheetStore.getState().open(resolvedPostId);
            }}
          >
            <Ionicons
              name="paper-plane-outline"
              size={18}
              color={colors.mutedForeground}
            />
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
              className="shrink text-[12px] font-semibold text-app-fg dark:text-app-fg-dark"
            >
              Chia sẻ
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
});
