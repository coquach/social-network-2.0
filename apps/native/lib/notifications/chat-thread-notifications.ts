import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidStyle,
} from 'react-native-notify-kit';
import { Platform } from 'react-native';
import { NotificationStatus, resolveNotificationDisplay } from '@repo/shared';

import {
  toChatNotificationPayload,
  type NotificationData,
} from './notification-payload';

const CHAT_CHANNEL_GROUP_ID = 'chat';
const CHAT_CHANNEL_ID = 'messages';
const REGULAR_CHANNEL_ID = 'general';
const CHAT_NOTIFICATION_GROUP_ID = 'chat-threads';
const CHAT_SUMMARY_NOTIFICATION_ID = 'chat-thread-summary';
const CHAT_THREAD_STORAGE_KEY = '@sentimeta:chat-thread-notifications';
const MAX_THREAD_MESSAGES = 5;

export type ChatThreadNotificationPayload = {
  conversationId: string;
  messageId: string;
  senderId: string;
  senderName: string;
  conversationName?: string;
  isGroup: boolean;
  preview: string;
  unreadCount: number;
  senderAvatar?: string;
  sentAt?: number | string;
};

type ChatThreadMessage = {
  messageId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  preview: string;
  timestamp: number;
};

type ChatThreadState = {
  conversationId: string;
  isGroup: boolean;
  conversationName?: string;
  unreadCount: number;
  messages: ChatThreadMessage[];
  updatedAt: number;
};

type ChatThreadStateMap = Record<string, ChatThreadState>;

const isAndroid = Platform.OS === 'android';
const isNative = Platform.OS === 'android' || Platform.OS === 'ios';

const IOS_FOREGROUND_PRESENTATION = {
  badge: true,
  sound: true,
  banner: true,
  list: true,
} as const;

const getThreadNotificationId = (conversationId: string) =>
  `chat-thread:${conversationId}`;

const normalizeTimestamp = (value?: number | string) => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string') {
    const timestamp = Date.parse(value);
    if (Number.isFinite(timestamp)) {
      return timestamp;
    }
  }

  return Date.now();
};

const sanitizePreview = (value?: string) => {
  if (!value?.trim()) {
     return 'Bạn có tin nhắn mới';
  }

  const normalized = value.replace(/\s+/g, ' ').trim();
  return normalized.length > 120
    ? `${normalized.slice(0, 117).trim()}...`
    : normalized;
};

const toSafeHttpUrl = (value?: string | null): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : undefined;
};

const getConversationTitle = (thread: ChatThreadState) =>
  thread.isGroup
    ? thread.conversationName || 'Nhóm chat'
    : thread.messages.at(-1)?.senderName || 'Tin nhắn mới';

async function readThreadStateMap(): Promise<ChatThreadStateMap> {
  try {
    const rawValue = await AsyncStorage.getItem(CHAT_THREAD_STORAGE_KEY);
    return rawValue ? (JSON.parse(rawValue) as ChatThreadStateMap) : {};
  } catch (error) {
    console.warn(
      '[notifications] Failed to read chat thread notification state:',
      error,
    );
    return {};
  }
}

async function writeThreadStateMap(stateMap: ChatThreadStateMap) {
  await AsyncStorage.setItem(CHAT_THREAD_STORAGE_KEY, JSON.stringify(stateMap));
}

export async function ensureChatThreadNotificationInfrastructure() {
  if (!isAndroid) {
    return;
  }

  await notifee.createChannelGroup({
    id: CHAT_CHANNEL_GROUP_ID,
    name: 'Chat',
  });

  await notifee.createChannel({
    id: CHAT_CHANNEL_ID,
    name: 'Messages',
    description: 'Incoming chat message notifications',
    groupId: CHAT_CHANNEL_GROUP_ID,
    importance: AndroidImportance.HIGH,
    sound: 'message',
    vibration: true,
    vibrationPattern: [250, 150, 250, 150],
    lights: true,
    lightColor: '#2563EB',
    badge: true,
  });

  await notifee.createChannel({
    id: REGULAR_CHANNEL_ID,
    name: 'General',
    description: 'General notifications like likes, comments, and requests',
    importance: AndroidImportance.HIGH,
    sound: 'general',
    vibration: true,
    lights: true,
    lightColor: '#10B981',
    badge: true,
  });

  await notifee.createChannel({
    id: 'calls',
    name: 'Calls',
    description: 'Incoming video and audio call notifications',
    importance: AndroidImportance.HIGH,
    sound: 'message',
    vibration: true,
    vibrationPattern: [1000, 1000, 1000, 1000, 1000, 1000],
    lights: true,
    lightColor: '#DC2626',
    badge: true,
  });
}

export async function displayRegularNotification(data: NotificationData) {
  if (!isNative) {
    return;
  }

  await ensureChatThreadNotificationInfrastructure();

  const notificationId = (typeof data.messageId === 'string' ? data.messageId : undefined) || `regular:${Date.now()}`;
  const nowIso = new Date().toISOString();
  const display = resolveNotificationDisplay({
    _id: notificationId,
    userId: typeof data.userId === 'string' ? data.userId : '',
    type: typeof data.type === 'string' ? data.type : 'base_noti',
    category: typeof data.category === 'string' ? data.category : undefined,
    severity: typeof data.severity === 'string' ? data.severity : undefined,
    title: typeof data.title === 'string' ? data.title : undefined,
    message: typeof data.body === 'string' ? data.body : undefined,
    status: NotificationStatus.UNREAD,
    createdAt: nowIso,
    updatedAt: nowIso,
    payload: {
      actorAvatar: typeof data.actorAvatar === 'string' ? data.actorAvatar : undefined,
      content: typeof data.body === 'string' ? data.body : undefined,
    },
  });

  const title = display.displayTitle;
  const body = display.displayMessage || (typeof data.body === 'string' ? data.body : '');

  // Coerce all values to string for Notifee's flat data structure
  const flatData: Record<string, string> = {};
  Object.keys(data).forEach((key) => {
    if (data[key] !== undefined && data[key] !== null) {
      flatData[key] = String(data[key]);
    }
  });

  const safeActorAvatar = toSafeHttpUrl(display.actorAvatar);

  await notifee.displayNotification({
    id: notificationId,
    title,
    body,
    data: flatData,
    android: {
      channelId: REGULAR_CHANNEL_ID,
      ...(safeActorAvatar ? { largeIcon: safeActorAvatar } : {}),
      pressAction: {
        id: 'open-regular-notification',
      },
      showTimestamp: true,
      onlyAlertOnce: true,
    },
    ios: {
      sound: 'default',
      foregroundPresentationOptions: IOS_FOREGROUND_PRESENTATION,
    },
  });
}

export async function upsertChatThreadNotification(
  payload: ChatThreadNotificationPayload,
) {
  if (!isNative) {
    return;
  }

  await ensureChatThreadNotificationInfrastructure();

  const stateMap = await readThreadStateMap();
  const timestamp = normalizeTimestamp(payload.sentAt);
  const nextMessage: ChatThreadMessage = {
    messageId: payload.messageId,
    senderId: payload.senderId,
    senderName: payload.senderName,
    senderAvatar: payload.senderAvatar,
    preview: sanitizePreview(payload.preview),
    timestamp,
  };

  const currentThread = stateMap[payload.conversationId];
  const dedupedMessages = (currentThread?.messages || []).filter(
    (message) => message.messageId !== payload.messageId,
  );
  const nextMessages = [...dedupedMessages, nextMessage]
    .sort((left, right) => left.timestamp - right.timestamp)
    .slice(-MAX_THREAD_MESSAGES);

  const nextThread: ChatThreadState = {
    conversationId: payload.conversationId,
    isGroup: payload.isGroup,
    conversationName: payload.conversationName,
    unreadCount:
      Number.isFinite(payload.unreadCount) && payload.unreadCount > 0
        ? payload.unreadCount
        : Math.max(currentThread?.unreadCount || 0, 1),
    messages: nextMessages,
    updatedAt: timestamp,
  };

  stateMap[payload.conversationId] = nextThread;
  await writeThreadStateMap(stateMap);

  const latestMessage = nextMessages.at(-1);
  const notificationId = getThreadNotificationId(payload.conversationId);
  const conversationTitle = getConversationTitle(nextThread);
  const title =
    nextThread.unreadCount > 1
      ? `${conversationTitle} (${nextThread.unreadCount} tin nhắn mới)`
      : conversationTitle;
  const body = payload.isGroup
    ? latestMessage
      ? `${latestMessage.senderName}: ${latestMessage.preview}`
      : payload.senderName
    : latestMessage?.preview || 'Bạn có tin nhắn mới';
  const androidStyle =
    nextMessages.length > 1
      ? ({
          type: AndroidStyle.INBOX,
          lines: nextMessages.map((message) =>
            payload.isGroup
              ? `${message.senderName}: ${message.preview}`
              : message.preview,
          ),
        } as const)
      : ({
          type: AndroidStyle.BIGTEXT,
          text: body,
        } as const);

  const hasMultipleThreads = Object.keys(stateMap).length > 1;
  const senderAvatar = toSafeHttpUrl(
    latestMessage?.senderAvatar || payload.senderAvatar,
  );

  await notifee.displayNotification({
    id: notificationId,
    title,
    body,
    data: {
      type: 'message',
      conversationId: payload.conversationId,
      messageId: payload.messageId,
      senderId: payload.senderId,
      senderName: payload.senderName,
      conversationName: payload.conversationName || '',
      isGroup: payload.isGroup ? 'true' : 'false',
    },
    android: {
      channelId: CHAT_CHANNEL_ID,
      category: AndroidCategory.MESSAGE,
      ...(senderAvatar
        ? { largeIcon: senderAvatar, circularLargeIcon: true }
        : {}),
      pressAction: {
        id: 'open-chat',
      },
      ...(hasMultipleThreads ? { groupId: CHAT_NOTIFICATION_GROUP_ID } : {}),
      showTimestamp: true,
      timestamp,
      onlyAlertOnce: false,
      style: androidStyle,
    },
    ios: {
      sound: 'default',
      threadId: payload.conversationId,
      foregroundPresentationOptions: IOS_FOREGROUND_PRESENTATION,
    },
  });

  if (isAndroid) {
    await syncChatThreadSummaryNotification(stateMap);
  }
}

export async function upsertChatThreadNotificationFromData(
  data: NotificationData | undefined,
) {
  const payload = toChatNotificationPayload(data);

  if (!payload) {
    return false;
  }

  await upsertChatThreadNotification(payload);
  return true;
}

async function syncChatThreadSummaryNotification(stateMap: ChatThreadStateMap) {
  const threads = Object.values(stateMap).sort(
    (left, right) => right.updatedAt - left.updatedAt,
  );

  if (threads.length <= 1) {
    await notifee.cancelNotification(CHAT_SUMMARY_NOTIFICATION_ID);
    return;
  }

  const totalUnread = threads.reduce(
    (sum, thread) => sum + Math.max(thread.unreadCount, 0),
    0,
  );
  const summaryLines = threads.slice(0, 5).map((thread) => {
    const latestMessage = thread.messages.at(-1);
    return `${getConversationTitle(thread)}: ${latestMessage?.preview || 'Bạn có tin nhắn mới'}`;
  });

  await notifee.displayNotification({
    id: CHAT_SUMMARY_NOTIFICATION_ID,
    title: `${totalUnread} tin nhắn mới`,
    body: `${threads.length} cuộc trò chuyện có tin nhắn mới`,
    android: {
      channelId: CHAT_CHANNEL_ID,
      groupId: CHAT_NOTIFICATION_GROUP_ID,
      groupSummary: true,
      pressAction: {
        id: 'open-notifications',
      },
      style: {
        type: AndroidStyle.INBOX,
        lines: summaryLines,
        summary: `${threads.length} cuộc trò chuyện`,
      },
      onlyAlertOnce: true,
    },
  });
}

export async function clearChatThreadNotification(conversationId: string) {
  if (!isNative) {
    return;
  }

  const stateMap = await readThreadStateMap();
  delete stateMap[conversationId];
  await writeThreadStateMap(stateMap);
  await notifee.cancelNotification(getThreadNotificationId(conversationId));
  if (isAndroid) {
    await syncChatThreadSummaryNotification(stateMap);
  }
}

export async function clearAllChatThreadNotifications() {
  if (!isNative) {
    return;
  }

  await AsyncStorage.removeItem(CHAT_THREAD_STORAGE_KEY);
  if (isAndroid) {
    await notifee.cancelNotification(CHAT_SUMMARY_NOTIFICATION_ID);
  }
  const displayed = await notifee.getDisplayedNotifications();
  const threadIds = displayed
    .map((item) => item.notification.id)
    .filter((id): id is string => Boolean(id?.startsWith('chat-thread:')));

  await Promise.all(threadIds.map((id) => notifee.cancelNotification(id)));
}

export async function displayCallNotification(data: NotificationData) {
  if (!isNative) {
    return;
  }

  await ensureChatThreadNotificationInfrastructure();

  const callerName = typeof data.callerName === 'string' ? data.callerName : 'Cuộc gọi mới';
  const callLabel = data.callType === 'video' ? 'cuộc gọi video' : 'cuộc gọi thoại';

  await notifee.displayNotification({
    id: `call:${data.callId}`,
    title: callerName,
    body: `Có ${callLabel} đến...`,
    android: {
      channelId: 'calls',
      category: AndroidCategory.CALL,
      importance: AndroidImportance.HIGH,
      ongoing: true,
      sound: 'message',
      timeoutAfter: 30000,
      vibrationPattern: [1000, 1000, 1000, 1000, 1000, 1000],
      pressAction: {
        id: 'default',
        launchActivity: 'default',
      },
      fullScreenAction: {
        id: 'default',
        launchActivity: 'default',
      },
      actions: [
        {
          title: 'Chấp nhận',
          pressAction: {
            id: 'answer_call',
            launchActivity: 'default',
          },
        },
        {
          title: 'Từ chối',
          pressAction: {
            id: 'reject_call',
          },
        },
      ],
    },
    ios: {
      sound: 'default',
      critical: true,
      foregroundPresentationOptions: IOS_FOREGROUND_PRESENTATION,
    },
    data: data as any,
  });
}

export async function cancelCallNotification(callId: string) {
  if (!isNative) {
    return;
  }
  await notifee.cancelNotification(`call:${callId}`);
}
