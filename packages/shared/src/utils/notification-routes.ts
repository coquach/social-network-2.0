import type { NotificationDTO } from '../types/notification.types';

export type NotificationData = Record<string, string | undefined> & {
  type?: string;
  conversationId?: string;
  messageId?: string;
  senderId?: string;
  senderName?: string;
  conversationName?: string;
  senderAvatar?: string;
  preview?: string;
  unreadCount?: string;
  sentAt?: string;
  targetType?: string;
  targetId?: string;
  actorId?: string;
  actorName?: string;
  actorAvatar?: string;
  title?: string;
  body?: string;
  callId?: string;
  callType?: string;
  callerId?: string;
  callerName?: string;
  callerAvatar?: string;
  isGroup?: string;
  userId?: string;
};

const SAFE_INTERNAL_ORIGIN = 'https://sentimeta.internal';
const ASCII_CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;

const isSafeInternalActionUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return false;
  }
  if (ASCII_CONTROL_CHARS_RE.test(value)) {
    return false;
  }
  try {
    return new URL(value, SAFE_INTERNAL_ORIGIN).origin === SAFE_INTERNAL_ORIGIN;
  } catch {
    return false;
  }
};

/**
 * Maps incoming notification data to the correct route.
 * Fully dry and platform-aware, sharing single source of truth between Web & Native.
 */
export const getNotificationRoute = (
  data: NotificationData | NotificationDTO | undefined,
  platform: 'web' | 'native' = 'web',
): string => {
  if (!data) {
    return '/notifications';
  }

  // 0. Prefer backend actionUrl on web if it is a valid internal path
  if (
    platform === 'web' &&
    'actionUrl' in data &&
    isSafeInternalActionUrl(data.actionUrl)
  ) {
    return data.actionUrl;
  }

  // 1. Extract type
  const type = typeof data.type === 'string' ? data.type : '';
  if (!type) {
    return '/notifications';
  }

  // 2. Extract properties based on DTO vs flat structure
  let conversationId: string | undefined;
  let targetId: string | undefined;
  let actorId: string | undefined;

  if ('payload' in data && data.payload && typeof data.payload === 'object') {
    const payload = data.payload as Record<string, unknown>;
    conversationId = typeof payload.conversationId === 'string' ? payload.conversationId : undefined;
    targetId = typeof payload.targetId === 'string' ? payload.targetId : undefined;
    actorId = typeof payload.actorId === 'string' ? payload.actorId : undefined;
  } else {
    const flatData = data as NotificationData;
    conversationId = flatData.conversationId;
    targetId = flatData.targetId;
    actorId = flatData.actorId;
  }

  // 3. Chat / Message / Call / Proactive Intervention routing
  if (type.toLowerCase() === 'proactive_intervention') {
    return platform === 'native' ? '/(main)/sentiment' : '/emotions';
  }

  if (type === 'call') {
    return '/chat/call';
  }

  if (type === 'message' || (!targetId && conversationId)) {
    if (!conversationId) {
      return '/notifications';
    }

    return platform === 'web' ? `/conversations/${conversationId}` : `/chat/${conversationId}`;
  }

  // 4. Platform-specific routing mapping
  if (platform === 'native') {
    switch (type) {
      case 'friendship_request':
        return '/(stack)/friends?tab=requests';
      case 'friendship_accept':
      case 'friend':
        return '/(stack)/friends';
      case 'follow':
        return '/profile';
      case 'comment':
      case 'reply_comment':
      case 'reaction':
      case 'share':
        return targetId ? `/(stack)/posts/${targetId}` : '/(stack)/notifications';
      case 'group_noti':
      case 'join_request_approved':
        return targetId ? `/(stack)/groups/${targetId}` : '/(stack)/groups';
      default:
        return '/(stack)/notifications';
    }
  }

  // Web Next.js routing
  switch (type) {
    case 'friendship_request':
      return '/friends/requests';
    case 'friendship_accept':
    case 'friend':
      return '/friends';
    case 'follow':
      return actorId || targetId ? `/profile/${actorId || targetId}` : '/notifications';
    case 'comment':
    case 'reply_comment':
    case 'reaction':
    case 'share':
      return targetId ? `/posts/${targetId}` : '/notifications';
    case 'group_noti':
    case 'join_request_approved':
      return targetId ? `/groups/${targetId}` : '/groups';
    case 'group_invite':
      return '/groups/invites';
    default:
      return '/notifications';
  }
};
