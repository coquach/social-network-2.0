import {
  extractProactiveCheckinContext,
  resolveNotificationDisplay,
  type NotificationDTO,
  type ProactiveCheckinContext,
} from '@repo/shared';

export const NUDGE_DISMISSED_STORAGE_PREFIX =
  'sentimeta-assistant-nudge-dismissed:v1:';
export const NUDGE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_DISMISSED_IDS = 50;

export type AssistantNudgeVariant = 'fresh' | 'activeThread';

export const ASSISTANT_NUDGE_COPY: Record<AssistantNudgeVariant, string> = {
  fresh:
    'Mình thấy dạo này bạn có vẻ hơi mệt mỏi. Nếu muốn chia sẻ chút gì đó, mình luôn ở đây lắng nghe bạn nhé.',
  activeThread:
    'Có vẻ bạn đang có chút áp lực. Bạn có thể mở một cuộc trò chuyện mới để tâm sự riêng với mình về điều này nhé.',
};

function hashFallbackText(value: string): string {
  // Deterministic FNV-1a 32-bit hash so raw wellness text is never persisted in localStorage
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `prompt:${(hash >>> 0).toString(16)}`;
}

export function getNudgeKey(context: ProactiveCheckinContext): string {
  const interventionId = context.interventionId?.trim();
  if (interventionId) return interventionId;
  const normalizedPrompt = context.promptContext.trim();
  return normalizedPrompt ? hashFallbackText(normalizedPrompt) : '';
}

export function getDismissedNudgeIds(userId: string): Set<string> {
  if (typeof window === 'undefined' || !userId) {
    return new Set();
  }
  try {
    const raw = window.localStorage.getItem(
      `${NUDGE_DISMISSED_STORAGE_PREFIX}${userId}`,
    );
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((item): item is string => typeof item === 'string'),
    );
  } catch {
    return new Set();
  }
}

export function markNudgeDismissed(
  userId: string,
  nudgeKey: string,
): Set<string> {
  const next = getDismissedNudgeIds(userId);
  if (!nudgeKey) return next;
  next.add(nudgeKey);
  const trimmed = Array.from(next).slice(-MAX_DISMISSED_IDS);
  const trimmedSet = new Set(trimmed);

  if (typeof window !== 'undefined' && userId) {
    try {
      window.localStorage.setItem(
        `${NUDGE_DISMISSED_STORAGE_PREFIX}${userId}`,
        JSON.stringify(trimmed),
      );
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  return trimmedSet;
}

export function findLatestUnreadProactiveNudge(
  notifications: NotificationDTO[],
  nowMs: number = Date.now(),
): { context: ProactiveCheckinContext; notificationId: string } | null {
  for (const notif of notifications) {
    const display = resolveNotificationDisplay(notif);
    if (!display.isProactiveIntervention || !display.isUnread) {
      continue;
    }

    const createdAtMs = Date.parse(notif.createdAt);
    if (!Number.isFinite(createdAtMs) || nowMs - createdAtMs > NUDGE_MAX_AGE_MS) {
      continue;
    }

    const context = extractProactiveCheckinContext(notif);
    if (context) {
      return { context, notificationId: notif._id };
    }
  }
  return null;
}

export function isNudgeMarkedReadInNotifications(
  nudge: ProactiveCheckinContext,
  notifications: NotificationDTO[],
): boolean {
  const targetId = nudge.interventionId?.trim();
  if (!targetId) return false;

  for (const notif of notifications) {
    const display = resolveNotificationDisplay(notif);
    if (!display.isProactiveIntervention) continue;
    const notifInterventionId =
      typeof display.metadata.interventionId === 'string'
        ? display.metadata.interventionId.trim()
        : undefined;
    if (notif._id === targetId || notifInterventionId === targetId) {
      return !display.isUnread;
    }
  }
  return false;
}

export function resolveAssistantNudgeVariant(params: {
  hasExistingThreads: boolean;
  activeThreadId: string | null;
  historyMessageCount: number;
}): AssistantNudgeVariant {
  if (
    !params.hasExistingThreads ||
    (params.activeThreadId === 'new' && params.historyMessageCount === 0)
  ) {
    return 'fresh';
  }
  return 'activeThread';
}
