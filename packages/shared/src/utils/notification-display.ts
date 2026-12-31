import { format } from 'date-fns';
import { vi } from 'date-fns/locale';
import type { NotificationDTO } from '../types/notification.types';
import { formatRelativeTime, parseSafeDate } from './date';

export type NotificationDisplayVariant =
  | 'critical'
  | 'warning'
  | 'wellness'
  | 'interaction'
  | 'system';

export type NotificationIconKey =
  | 'ShieldAlert'
  | 'AlertTriangle'
  | 'HeartHandshake'
  | 'Heart'
  | 'MessageCircle'
  | 'UserPlus'
  | 'Users'
  | 'Bell';

export interface ResolvedNotificationDisplay {
  displayTitle: string;
  displayMessage: string;
  actorAvatar: string | null;
  variant: NotificationDisplayVariant;
  iconKey: NotificationIconKey;
  iconContainerClass: string;
  badgeIconKey: NotificationIconKey | null;
  badgeBgClass: string;
  isUnread: boolean;
  isContentBlocked: boolean;
  isProactiveIntervention: boolean;
  isCrisis: boolean;
  metadata: Record<string, unknown>;
  relativeTime: string;
}

const FALLBACK_TITLE_MAP: Record<string, string> = {
  content_blocked: 'Nội dung bị ẩn',
  resolve_content: 'Kết quả xử lý nội dung',
  content_warning: 'Lưu ý quy chuẩn cộng đồng',
  content_support: 'Hỗ trợ sức khỏe tinh thần',
  proactive_intervention: 'Sentimeta quan tâm đến bạn',
  friendship_request: 'Lời mời kết bạn',
  friendship_accept: 'Chấp nhận kết bạn',
  friend: 'Bạn bè',
  follow: 'Người theo dõi mới',
  comment: 'Bình luận mới',
  reply_comment: 'Phản hồi bình luận',
  reaction: 'Cảm xúc mới',
  share: 'Chia sẻ bài viết',
  group_noti: 'Thông báo nhóm',
  group_invite: 'Lời mời tham gia nhóm',
  join_request_approved: 'Yêu cầu tham gia được chấp thuận',
  base_noti: 'Thông báo hệ thống',
};

const INTERACTION_TYPES = new Set([
  'reaction',
  'comment',
  'reply_comment',
  'share',
  'friendship_request',
  'friendship_accept',
  'friend',
  'follow',
  'group_noti',
  'group_invite',
  'join_request_approved',
]);

const IGNORED_AVATAR_PATTERNS = [
  'sentimeta.vercel.app/logo.svg',
  '/images/placeholder.png',
];

function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (IGNORED_AVATAR_PATTERNS.some((pattern) => trimmed.includes(pattern))) {
    return null;
  }
  if (
    !trimmed.startsWith('http://') &&
    !trimmed.startsWith('https://') &&
    !trimmed.startsWith('/')
  ) {
    return null;
  }
  return trimmed;
}

function resolveInteractionIcon(type: string): {
  iconKey: NotificationIconKey;
  badgeBgClass: string;
} {
  switch (type) {
    case 'reaction':
      return { iconKey: 'Heart', badgeBgClass: 'bg-rose-500' };
    case 'comment':
    case 'reply_comment':
      return { iconKey: 'MessageCircle', badgeBgClass: 'bg-sky-500' };
    case 'friendship_request':
    case 'friendship_accept':
    case 'friend':
    case 'follow':
      return { iconKey: 'UserPlus', badgeBgClass: 'bg-indigo-500' };
    case 'group_noti':
    case 'group_invite':
    case 'join_request_approved':
      return { iconKey: 'Users', badgeBgClass: 'bg-teal-500' };
    default:
      return { iconKey: 'Bell', badgeBgClass: 'bg-sky-500' };
  }
}

/**
 * Format compact relative time for notifications:
 * - Within 24h: "Vừa xong", "5 phút trước", "2 giờ trước"
 * - Older: "10:03 • 03/12"
 */
export function formatNotificationTime(
  dateInput?: string | Date | number | null,
): string {
  if (!dateInput) return '';
  const date = parseSafeDate(dateInput);
  const diffMs = Math.max(0, Date.now() - date.getTime());
  const oneDayMs = 24 * 60 * 60 * 1000;

  if (diffMs < oneDayMs) {
    return formatRelativeTime(date);
  }
  return format(date, 'HH:mm • dd/MM', { locale: vi });
}

/**
 * Resolve unified display metadata for a NotificationDTO across Web and Native.
 */
export function resolveNotificationDisplay(
  notif: NotificationDTO,
): ResolvedNotificationDisplay {
  const safePayload =
    notif.payload && typeof notif.payload === 'object'
      ? (notif.payload as Record<string, unknown>)
      : {};
  const safeMeta =
    notif.metadata && typeof notif.metadata === 'object'
      ? notif.metadata
      : notif.meta && typeof notif.meta === 'object'
        ? notif.meta
        : {};
  const mergedMetadata: Record<string, unknown> = {
    ...safePayload,
    ...safeMeta,
  };

  const rawType = typeof notif.type === 'string' ? notif.type.trim() : '';
  const normalizedType = rawType.toLowerCase();
  const category =
    typeof notif.category === 'string' ? notif.category.toUpperCase() : '';
  const severity =
    typeof notif.severity === 'string' ? notif.severity.toUpperCase() : '';

  // 1. Display Title (never expose raw BASE NOTI / base_noti)
  const backendTitle =
    typeof notif.title === 'string' ? notif.title.trim() : '';
  const isRawBaseNoti =
    backendTitle.toLowerCase() === 'base_noti' ||
    backendTitle.toLowerCase() === 'base noti';

  const displayTitle =
    backendTitle && !isRawBaseNoti
      ? backendTitle
      : FALLBACK_TITLE_MAP[normalizedType] ?? 'Thông báo mới';

  // 2. Display Message
  const displayMessage =
    typeof notif.message === 'string' && notif.message.trim().length > 0
      ? notif.message.trim()
      : typeof safePayload.content === 'string' && safePayload.content.trim().length > 0
        ? safePayload.content.trim()
        : '';

  // 3. Unread state (support both status 'unread'/'read' and boolean isRead)
  const normalizedStatus =
    typeof notif.status === 'string' ? notif.status.toLowerCase() : '';
  const isUnread =
    normalizedStatus === 'unread'
      ? true
      : normalizedStatus === 'read'
        ? false
        : typeof notif.isRead === 'boolean'
          ? !notif.isRead
          : true;

  // 4. Semantic Variant, Icon & Avatar
  const isCriticalModeration =
    normalizedType === 'content_blocked' ||
    normalizedType === 'resolve_content' ||
    severity === 'CRITICAL';

  const isWarningModeration =
    normalizedType === 'content_warning' || severity === 'WARNING';

  const isProactiveIntervention = normalizedType === 'proactive_intervention';
  const rawRiskLevel =
    typeof mergedMetadata.riskLevel === 'string'
      ? mergedMetadata.riskLevel.toUpperCase()
      : '';
  const isCrisis = isProactiveIntervention && rawRiskLevel === 'CRISIS';

  const isWellness =
    normalizedType === 'content_support' ||
    isProactiveIntervention ||
    category === 'WELLNESS';

  const isInteraction =
    category === 'INTERACTION' ||
    category === 'SOCIAL' ||
    category === 'GROUP' ||
    INTERACTION_TYPES.has(normalizedType);

  let variant: NotificationDisplayVariant = 'system';
  let iconKey: NotificationIconKey = 'Bell';
  let iconContainerClass = 'bg-sky-50 text-sky-600';
  let actorAvatar: string | null = null;
  let badgeIconKey: NotificationIconKey | null = null;
  let badgeBgClass = 'bg-sky-500';

  if (isCriticalModeration) {
    variant = 'critical';
    iconKey = 'ShieldAlert';
    iconContainerClass = 'bg-rose-50 text-rose-600';
  } else if (isWarningModeration) {
    variant = 'warning';
    iconKey = 'AlertTriangle';
    iconContainerClass = 'bg-amber-50 text-amber-600';
  } else if (isCrisis) {
    variant = 'critical';
    iconKey = 'ShieldAlert';
    iconContainerClass = 'bg-rose-50 text-rose-600 ring-1 ring-rose-200/80';
  } else if (isWellness) {
    variant = 'wellness';
    iconKey = 'HeartHandshake';
    iconContainerClass = 'bg-teal-50 text-teal-600';
  } else if (isInteraction) {
    variant = 'interaction';
    const resolved = resolveInteractionIcon(normalizedType);
    iconKey = resolved.iconKey;
    badgeBgClass = resolved.badgeBgClass;
    iconContainerClass = 'bg-sky-50 text-sky-600';
    actorAvatar = sanitizeAvatarUrl(
      safePayload.actorAvatar ?? mergedMetadata.actorAvatar,
    );
    if (actorAvatar) {
      badgeIconKey = resolved.iconKey;
    }
  } else {
    variant = 'system';
    iconKey = 'Bell';
    iconContainerClass = 'bg-sky-50 text-sky-600';
  }

  return {
    displayTitle,
    displayMessage,
    actorAvatar,
    variant,
    iconKey,
    iconContainerClass,
    badgeIconKey,
    badgeBgClass,
    isUnread,
    isContentBlocked: normalizedType === 'content_blocked',
    isProactiveIntervention,
    isCrisis,
    metadata: mergedMetadata,
    relativeTime: formatNotificationTime(notif.createdAt),
  };
}

export interface NotificationDetails {
  /** Reason from metadata when it adds new information beyond displayMessage */
  extraReason: string | null;
  /** Related content snippet when distinct from displayMessage and reason */
  contentPreview: string | null;
  /** True when metadata contains additional details not already shown in displayMessage */
  hasExtraDetails: boolean;
}

function pickMetadataString(
  meta: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const val = meta[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

/**
 * Extract additional readable detail fields from a resolved notification's metadata
 * for inline expansion across Web and Native.
 */
export function extractNotificationDetails(
  display: Pick<ResolvedNotificationDisplay, 'displayMessage' | 'metadata'>,
): NotificationDetails {
  const meta = display.metadata;
  const normalizedMessage = display.displayMessage.trim();

  const reason = pickMetadataString(meta, [
    'reason',
    'moderationReason',
    'violationReason',
    'detail',
  ]);
  const extraReason =
    reason && reason !== normalizedMessage ? reason : null;

  const rawPreview = pickMetadataString(meta, [
    'contentPreview',
    'content',
    'snippet',
  ]);
  const contentPreview =
    rawPreview &&
    rawPreview !== normalizedMessage &&
    rawPreview !== reason
      ? rawPreview
      : null;

  const hasExtraDetails = Boolean(extraReason || contentPreview);

  return {
    extraReason,
    contentPreview,
    hasExtraDetails,
  };
}
