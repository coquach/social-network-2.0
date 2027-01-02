import AsyncStorage from '@react-native-async-storage/async-storage';
import { callService, isApiClientInitialized } from '@repo/shared';
import notifee, { EventType, type InitialNotification } from 'react-native-notify-kit';

import {
  getConversationId,
  isChatMessageNotificationData,
  type NotificationData
} from './notification-payload';

export const PENDING_CHAT_NOTIFICATION_NAVIGATION_KEY =
  '@sentimeta:pending-chat-notification-navigation';

/**
 * Persisted when user taps "Answer" on a call notification while the app is
 * in the background / killed. The foreground bootstrap reads this and triggers
 * the full answerCall flow (acceptCall REST + Stream join + store update).
 */
export const PENDING_CALL_ANSWER_KEY = '@sentimeta:pending-call-answer';

/**
 * Persisted when user taps "Reject" on a call notification while the app is
 * killed (headless) and the shared API client is not yet initialized.
 */
export const PENDING_CALL_REJECT_KEY = '@sentimeta:pending-call-reject';

export type PendingCallAnswer = {
  callId: string;
  conversationId: string;
  callType?: 'audio' | 'video';
  callerId?: string;
  recordedAt: string;
};

export type PendingCallReject = {
  callId: string;
  recordedAt: string;
};

export async function storePendingCallAnswer(
  callId: string,
  conversationId: string,
  options?: { callType?: 'audio' | 'video'; callerId?: string },
): Promise<void> {
  const payload: PendingCallAnswer = {
    callId,
    conversationId,
    callType: options?.callType,
    callerId: options?.callerId,
    recordedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(PENDING_CALL_ANSWER_KEY, JSON.stringify(payload));
}

export async function consumePendingCallAnswer(): Promise<PendingCallAnswer | null> {
  const raw = await AsyncStorage.getItem(PENDING_CALL_ANSWER_KEY);
  if (!raw) return null;
  await AsyncStorage.removeItem(PENDING_CALL_ANSWER_KEY);
  try {
    const parsed = JSON.parse(raw) as Partial<PendingCallAnswer> | null;
    if (
      !parsed ||
      typeof parsed.callId !== 'string' ||
      parsed.callId.length === 0 ||
      typeof parsed.conversationId !== 'string' ||
      parsed.conversationId.length === 0 ||
      typeof parsed.recordedAt !== 'string'
    ) {
      return null;
    }
    // Discard if older than 60 seconds — the call ring timeout is ~30s
    const ageMs = Date.now() - new Date(parsed.recordedAt).getTime();
    if (!Number.isFinite(ageMs) || ageMs > 60_000) return null;
    return {
      callId: parsed.callId,
      conversationId: parsed.conversationId,
      callType: parsed.callType === 'video' ? 'video' : 'audio',
      callerId: typeof parsed.callerId === 'string' ? parsed.callerId : undefined,
      recordedAt: parsed.recordedAt,
    };
  } catch {
    return null;
  }
}

export async function storePendingCallReject(callId: string): Promise<void> {
  const payload: PendingCallReject = {
    callId,
    recordedAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(PENDING_CALL_REJECT_KEY, JSON.stringify(payload));
}

export async function consumePendingCallReject(): Promise<PendingCallReject | null> {
  const raw = await AsyncStorage.getItem(PENDING_CALL_REJECT_KEY);
  if (!raw) return null;
  await AsyncStorage.removeItem(PENDING_CALL_REJECT_KEY);
  try {
    const parsed = JSON.parse(raw) as Partial<PendingCallReject> | null;
    if (
      !parsed ||
      typeof parsed.callId !== 'string' ||
      parsed.callId.length === 0 ||
      typeof parsed.recordedAt !== 'string'
    ) {
      return null;
    }
    const ageMs = Date.now() - new Date(parsed.recordedAt).getTime();
    if (!Number.isFinite(ageMs) || ageMs > 60_000) return null;
    return {
      callId: parsed.callId,
      recordedAt: parsed.recordedAt,
    };
  } catch {
    return null;
  }
}

type PendingChatNavigation = {
  conversationId: string;
  recordedAt: string;
};

const toPendingNavigation = (
  data: NotificationData | undefined,
): PendingChatNavigation | null => {
  if (!isChatMessageNotificationData(data)) {
    return null;
  }

  const conversationId = getConversationId(data);

  if (!conversationId) {
    return null;
  }

  return {
    conversationId,
    recordedAt: new Date().toISOString(),
  };
};

async function storePendingChatNavigation(data: NotificationData | undefined) {
  const pendingNavigation = toPendingNavigation(data);

  if (!pendingNavigation) {
    return;
  }

  await AsyncStorage.setItem(
    PENDING_CHAT_NOTIFICATION_NAVIGATION_KEY,
    JSON.stringify(pendingNavigation),
  );
}

export async function consumePendingChatNavigation() {
  const rawValue = await AsyncStorage.getItem(
    PENDING_CHAT_NOTIFICATION_NAVIGATION_KEY,
  );

  if (!rawValue) {
    return null;
  }

  await AsyncStorage.removeItem(PENDING_CHAT_NOTIFICATION_NAVIGATION_KEY);
  try {
    const parsed = JSON.parse(rawValue) as Partial<PendingChatNavigation> | null;
    if (
      !parsed ||
      typeof parsed.conversationId !== 'string' ||
      parsed.conversationId.length === 0 ||
      typeof parsed.recordedAt !== 'string'
    ) {
      return null;
    }
    return {
      conversationId: parsed.conversationId,
      recordedAt: parsed.recordedAt,
    };
  } catch {
    return null;
  }
}

export async function extractConversationIdFromInitialNotification(
  initialNotification: InitialNotification | null,
) {
  const data = initialNotification?.notification?.data as
    | NotificationData
    | undefined;

  if (!isChatMessageNotificationData(data)) {
    return null;
  }

  return getConversationId(data);
}

notifee.onBackgroundEvent(async ({ type, detail }) => {
  if (type !== EventType.PRESS && type !== EventType.ACTION_PRESS) {
    return;
  }

  const data = detail.notification?.data as NotificationData | undefined;

  if (detail.pressAction?.id === 'answer_call') {
    const callId = data?.callId;
    const conversationId = data?.conversationId;
    if (typeof callId === 'string' && typeof conversationId === 'string') {
      // Persist intent so the foreground bootstrap can run the full join flow
      // (acceptCall REST + Stream join + store hydration).
      await storePendingCallAnswer(callId, conversationId, {
        callType: data?.callType === 'video' ? 'video' : 'audio',
        callerId: typeof data?.callerId === 'string' ? data.callerId : undefined,
      });
    }
    if (detail.notification?.id) {
      await notifee.cancelNotification(detail.notification.id);
    }
    return;
  }

  if (detail.pressAction?.id === 'reject_call') {
    const callId = data?.callId;
    if (typeof callId === 'string') {
      if (isApiClientInitialized()) {
        try {
          await callService.rejectCall(callId);
        } catch (err) {
          console.error('[notifications] Failed to reject call in background:', err);
          await storePendingCallReject(callId);
        }
      } else {
        // Headless wake before React/API client mount: defer reject until bootstrap
        await storePendingCallReject(callId);
      }
    }
    if (detail.notification?.id) {
      await notifee.cancelNotification(detail.notification.id);
    }
    return;
  }

  await storePendingChatNavigation(data);
});
