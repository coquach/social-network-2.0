import {
  FlashList,
  type FlashListRef,
  type ListRenderItemInfo,
} from '@shopify/flash-list';
import { Ionicons } from '@expo/vector-icons';
import type { MessageDTO } from '@repo/shared';
import { Spinner } from 'heroui-native/spinner';
import React from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Text,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { ChatMessageBubble } from '~/components/chat/chat-message-bubble';
import { formatMessageDateLabel, getChatDayKey } from '~/lib/chat-date-utils';
import { PrimaryButton } from '~/components/ui/app-button';

type ParticipantVisual = {
  name: string;
  avatarUrl?: string;
};

type ConversationMessageListProps = {
  messages: MessageDTO[];
  currentUserId?: string | null;
  participantMap: Map<string, ParticipantVisual>;
  lastSeenMap: Map<string, string>;
  isLoading?: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadEarlier?: () => void;
  onReachedBottom?: () => void;
  onLongPressMessage?: (message: MessageDTO) => void;
};

type MessageListRow =
  | {
      id: string;
      type: 'date';
      label: string;
    }
  | {
      id: string;
      type: 'message';
      message: MessageDTO;
      senderName: string;
      senderAvatarUrl?: string;
      showAvatar: boolean;
      seenUsers: ParticipantVisual[];
      seenOverflow: number;
      isLastMessage: boolean;
    };

function DateDivider({ label }: { label: string }) {
  return (
    <Animated.View
      entering={FadeIn.duration(160)}
      className="items-center py-4"
    >
      <View className="rounded-full bg-app-surface-elevated px-3 py-1.5 dark:bg-app-surface-elevated-dark">
        <Text className="text-[11px] font-semibold text-app-muted-fg dark:text-app-muted-fg-dark">
          {label}
        </Text>
      </View>
    </Animated.View>
  );
}

function EmptyState() {
  return (
    <View className="items-center justify-center px-6">
      <View className="h-16 w-16 items-center justify-center rounded-[24px] bg-app-primary/12 dark:bg-app-primary-dark/16">
        <Ionicons
          name="chatbubble-ellipses-outline"
          size={28}
          color="#0ea5e9"
        />
      </View>
      <Text className="mt-5 text-center text-lg font-bold text-app-fg dark:text-app-fg-dark">
        Chưa có tin nhắn nào
      </Text>
      <Text className="mt-2 max-w-[19rem] text-center text-sm leading-6 text-app-muted-fg dark:text-app-muted-fg-dark">
        Hãy gửi lời chào đầu tiên để bắt đầu cuộc trò chuyện này.
      </Text>
    </View>
  );
}

const buildRows = (
  messages: MessageDTO[],
  participantMap: Map<string, ParticipantVisual>,
  lastSeenMap: Map<string, string>,
): MessageListRow[] => {
  const rows: MessageListRow[] = [];
  const seenByMessageId = new Map<string, string[]>();

  lastSeenMap.forEach((lastSeenMessageId, userId) => {
    if (!lastSeenMessageId) {
      return;
    }

    const current = seenByMessageId.get(lastSeenMessageId) ?? [];
    current.push(userId);
    seenByMessageId.set(lastSeenMessageId, current);
  });

  // Build rows from NEWEST to OLDEST for inverted list
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i];
    const prevMessage = i > 0 ? messages[i - 1] : null; // Older message
    const nextMessage = i < messages.length - 1 ? messages[i + 1] : null; // Newer message

    const sender = participantMap.get(message.senderId);
    const seenUserIds = (seenByMessageId.get(message._id) ?? []).filter(
      (userId) => userId !== message.senderId,
    );

    rows.push({
      id: message.clientTempId ?? message._id,
      type: 'message',
      message,
      senderName: sender?.name ?? 'Người dùng',
      senderAvatarUrl: sender?.avatarUrl,
      // Show avatar for the LATEST message in a group from same sender
      showAvatar: !nextMessage || nextMessage.senderId !== message.senderId,
      seenUsers: seenUserIds
        .map((userId) => participantMap.get(userId))
        .filter((user): user is ParticipantVisual => Boolean(user))
        .slice(0, 3),
      seenOverflow: Math.max(0, seenUserIds.length - 3),
      isLastMessage: i === messages.length - 1,
    });

    const currentDateKey = getChatDayKey(message.createdAt);
    const prevDateKey = prevMessage ? getChatDayKey(prevMessage.createdAt) : null;

    if (currentDateKey !== prevDateKey) {
      rows.push({
        id: `date:${currentDateKey}`,
        type: 'date',
        label: formatMessageDateLabel(message.createdAt),
      });
    }
  }

  return rows;
};

export function ConversationMessageList({
  messages,
  currentUserId,
  participantMap,
  lastSeenMap,
  isLoading = false,
  hasNextPage = false,
  isFetchingNextPage = false,
  onLoadEarlier,
  onReachedBottom,
  onLongPressMessage,
}: ConversationMessageListProps) {
  const listRef = React.useRef<FlashListRef<MessageListRow>>(null);
  const [showScrollToBottom, setShowScrollToBottom] = React.useState(false);
  const isAtBottomRef = React.useRef(true);
  const prevAtBottomRef = React.useRef(true);
  const scrollOffsetRef = React.useRef(0);
  const hasInitialScrollRef = React.useRef(false);
  const previousLastMessageKeyRef = React.useRef<string | null>(null);
  const [highlightedMessageId, setHighlightedMessageId] = React.useState<
    string | null
  >(null);

  const rows = React.useMemo(() => {
    return buildRows(messages, participantMap, lastSeenMap);
  }, [lastSeenMap, messages, participantMap]);
  const lastMessage = messages.at(-1) ?? null;
  const lastMessageStableKey = lastMessage
    ? (lastMessage.clientTempId ?? lastMessage._id)
    : null;
  const rowIndexByMessageId = React.useMemo(() => {
    const map = new Map<string, number>();

    rows.forEach((row, index) => {
      if (row.type === 'message') {
        map.set(row.message._id, index);
      }
    });

    return map;
  }, [rows]);

  const scrollToBottomTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollToBottom = React.useCallback((animated = true) => {
    if (scrollToBottomTimerRef.current) {
      clearTimeout(scrollToBottomTimerRef.current);
      scrollToBottomTimerRef.current = null;
    }

    const doScroll = () => {
      if (rows.length > 0) {
        try {
          listRef.current?.scrollToIndex({
            index: 0,
            animated,
            viewPosition: 0,
          });
          return;
        } catch {
          // Fall back to scrollToOffset if FlashList has not measured index 0 yet
        }
      }
      listRef.current?.scrollToOffset({ offset: 0, animated });
    };

    requestAnimationFrame(() => {
      doScroll();
      // Second pass after FlashList finishes measuring the newly inserted row (especially on Android)
      scrollToBottomTimerRef.current = setTimeout(() => {
        listRef.current?.scrollToOffset({ offset: 0, animated: false });
        scrollToBottomTimerRef.current = null;
      }, 90);
    });
  }, [rows.length]);

  React.useEffect(() => {
    return () => {
      if (scrollToBottomTimerRef.current) {
        clearTimeout(scrollToBottomTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    if (messages.length === 0) {
      hasInitialScrollRef.current = false;
      previousLastMessageKeyRef.current = null;
      setShowScrollToBottom(false);
      prevAtBottomRef.current = true;
      isAtBottomRef.current = true;
      return;
    }

    if (!hasInitialScrollRef.current) {
      hasInitialScrollRef.current = true;
      previousLastMessageKeyRef.current = lastMessageStableKey;
      onReachedBottom?.();
    }
  }, [lastMessageStableKey, messages.length, onReachedBottom]);

  React.useEffect(() => {
    if (!lastMessage || !lastMessageStableKey) {
      return;
    }

    const previousKey = previousLastMessageKeyRef.current;

    if (!previousKey) {
      previousLastMessageKeyRef.current = lastMessageStableKey;
      return;
    }

    if (previousKey === lastMessageStableKey) {
      return;
    }

    previousLastMessageKeyRef.current = lastMessageStableKey;

    if (lastMessage.senderId === currentUserId || isAtBottomRef.current) {
      setShowScrollToBottom(false);
      // Avoid bounce when already glued to bottom (offset <= 12) on an inverted list
      const shouldAnimate = scrollOffsetRef.current > 12;
      scrollToBottom(shouldAnimate);
      if (lastMessage.senderId !== currentUserId && isAtBottomRef.current) {
        onReachedBottom?.();
      }
      return;
    }

    setShowScrollToBottom(true);
  }, [currentUserId, lastMessage, lastMessageStableKey, onReachedBottom, scrollToBottom]);

  React.useEffect(() => {
    if (!highlightedMessageId) {
      return;
    }

    const timeout = setTimeout(() => {
      setHighlightedMessageId((current) =>
        current === highlightedMessageId ? null : current,
      );
    }, 1400);

    return () => {
      clearTimeout(timeout);
    };
  }, [highlightedMessageId]);

  const handlePressReplyTo = React.useCallback(
    (messageId: string) => {
      const targetIndex = rowIndexByMessageId.get(messageId);
      if (targetIndex == null) {
        return;
      }

      listRef.current?.scrollToIndex({
        index: targetIndex,
        animated: true,
        viewPosition: 0.5,
      });
      setHighlightedMessageId(messageId);
    },
    [rowIndexByMessageId],
  );

  const handleScroll = React.useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset } = event.nativeEvent;
      scrollOffsetRef.current = contentOffset.y;
      // In inverted list, y offset near 0 is bottom
      const isAtBottom = contentOffset.y < 72;

      isAtBottomRef.current = isAtBottom;

      if (!prevAtBottomRef.current && isAtBottom) {
        onReachedBottom?.();
      }

      prevAtBottomRef.current = isAtBottom;

      if (isAtBottom && showScrollToBottom) {
        setShowScrollToBottom(false);
      }
    },
    [onReachedBottom, showScrollToBottom],
  );

  const renderItem = React.useCallback(
    ({ item }: ListRenderItemInfo<MessageListRow>) => {
      if (item.type === 'date') {
        return <DateDivider label={item.label} />;
      }

      return (
        <ChatMessageBubble
          message={item.message}
          senderName={item.senderName}
          senderAvatarUrl={item.senderAvatarUrl}
          showAvatar={item.showAvatar}
          seenUsers={item.seenUsers}
          seenOverflow={item.seenOverflow}
          isLastMessage={item.isLastMessage}
          highlighted={item.message._id === highlightedMessageId}
          onLongPress={onLongPressMessage}
          onPressReplyTo={handlePressReplyTo}
        />
      );
    },
    [
      handlePressReplyTo,
      highlightedMessageId,
      onLongPressMessage,
    ],
  );

  if (isLoading && messages.length === 0) {
    return (
      <View className="flex-1 items-center justify-center">
        <Spinner size="sm" color="default" />
      </View>
    );
  }

  if (rows.length === 0) {
    return (
      <View className="flex-1 items-center justify-center px-4">
        <EmptyState />
      </View>
    );
  }

  return (
    <View className="flex-1">
      <FlashList
        ref={listRef}
        data={rows}
        renderItem={renderItem}
        keyExtractor={(item: MessageListRow) => item.id}
        getItemType={(item: MessageListRow) => item.type}
        inverted
        {...({ estimatedItemSize: 84 } as any)}
        contentContainerStyle={{
          paddingTop: 14,
          paddingBottom: 24,
        }}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) {
            onLoadEarlier?.();
          }
        }}
        onEndReachedThreshold={0.2}
        ListFooterComponent={
          isFetchingNextPage ? (
            <View className="pb-4 pt-2">
              <Spinner size="sm" color="default" />
            </View>
          ) : (
            <View className="h-1" />
          )
        }
      />

      {showScrollToBottom ? (
        <View className="absolute bottom-5 left-0 right-0 items-center">
          <PrimaryButton
            className="rounded-full px-4 shadow-none"
            onPress={() => {
              setShowScrollToBottom(false);
              scrollToBottom(true);
              onReachedBottom?.();
            }}
          >
            <Ionicons name="arrow-down" size={16} color="#ffffff" />
            <Text className="ml-2 text-sm font-semibold text-white">
              Tin nhắn mới
            </Text>
          </PrimaryButton>
        </View>
      ) : null}
    </View>
  );
}
