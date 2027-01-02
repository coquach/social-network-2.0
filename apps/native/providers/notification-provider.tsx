import { useAuth } from '@clerk/expo';
import { useNativeAppPolicyReady } from './policy-provider';
import notifee, { EventType } from 'react-native-notify-kit';
import { notificationService, queryKeys } from '@repo/shared';
import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { getMessaging, onMessage, onTokenRefresh } from '@react-native-firebase/messaging';
import { usePathname, useRouter } from 'expo-router';
import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Platform, AppState } from 'react-native';

import {
  registerForPushNotificationsAsync,
  type NativePushRegistration,
} from '../utils/registerForPushNotificationsAsync';
import {
  isChatMessageNotificationData,
  isCallNotificationData,
  isCallCancelledNotificationData,
  getNotificationRoute,
  type NotificationData,
} from '~/lib/notifications/notification-payload';
import {
  consumePendingChatNavigation,
  consumePendingCallAnswer,
  consumePendingCallReject,
  extractConversationIdFromInitialNotification,
} from '~/lib/notifications/notifee-chat-events';
import {
  upsertChatThreadNotificationFromData,
  displayRegularNotification,
  displayCallNotification,
  cancelCallNotification,
} from '~/lib/notifications/chat-thread-notifications';
import { callService, useCallStore, CallSessionStatus, CallType } from '@repo/shared';

type NotificationContextValue = {
  pushToken: string | null;
  error: Error | null;
};

type NotificationProviderProps = {
  children: ReactNode;
};

const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined,
);

const appId =
  Constants.expoConfig?.android?.package ??
  Constants.expoConfig?.ios?.bundleIdentifier ??
  'com.sentimeta.app';

const getMessagingSafely = () => {
  try {
    return getMessaging();
  } catch (error) {
    console.warn('[notifications] Firebase Messaging unavailable:', error);
    return null;
  }
};

const normalizeError = (error: unknown) =>
  error instanceof Error ? error : new Error(String(error));

const isBackendCompatibleRegistration = (
  registration: NativePushRegistration | null,
): registration is NativePushRegistration & { pushToken: string } =>
  Boolean(registration && registration.pushToken);

const buildBackendPayload = (registration: NativePushRegistration & { pushToken: string }) => ({
  token: registration.pushToken,
  platform: registration.platform,
  provider: 'fcm' as const,
  appId,
  deviceId: Device.osBuildId ?? undefined,
  deviceName: Device.modelName ?? 'Device',
});

export function useNotification() {
  const context = useContext(NotificationContext);

  if (!context) {
    throw new Error(
      'useNotification must be used within a NotificationProvider',
    );
  }

  return context;
}

export const NotificationProvider = ({
  children,
}: NotificationProviderProps) => {
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();
  const appReady = useNativeAppPolicyReady();
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const registeredTokenRef = useRef<string | null>(null);
  const { setIncomingCall, setAutoAcceptCallId } = useCallStore();
  const queryClient = useQueryClient();
  const pathnameRef = useRef<string>('');
  const pathname = usePathname();

  useEffect(() => {
    pathnameRef.current = pathname || '';
  }, [pathname]);

  // Handle FCM foreground messages
  useEffect(() => {
    if (!appReady) return;
    const messagingInstance = getMessagingSafely();
    if (!messagingInstance) return;
    const unsubscribe = onMessage(messagingInstance, async (remoteMessage) => {
      const incomingData = remoteMessage.data as NotificationData | undefined;

      if (Platform.OS === 'android' || Platform.OS === 'ios') {
        if (isCallNotificationData(incomingData)) {
          if (incomingData) {
            const convId = incomingData.conversationId;
            const callId = incomingData.callId;
            const isInsideTargetChat = Boolean(
              convId && pathnameRef.current.includes(`/chat/${convId}`),
            );
            
            const { incomingCall, activeCall } = useCallStore.getState();
            const isCallAlreadyHandledInApp = (incomingCall?.id === callId) || (activeCall?.id === callId);

            if (!isInsideTargetChat && !(AppState.currentState === 'active' && isCallAlreadyHandledInApp)) {
              void displayCallNotification(incomingData).catch((notificationError) => {
                setError(normalizeError(notificationError));
              });
            }
          }
          return;
        }

        if (isCallCancelledNotificationData(incomingData)) {
          const callId = incomingData?.callId;
          if (typeof callId === 'string') {
            void cancelCallNotification(callId).catch((notificationError) => {
              setError(normalizeError(notificationError));
            });
          }
          return;
        }

        if (isChatMessageNotificationData(incomingData)) {
          const convId =
            typeof incomingData?.conversationId === 'string'
              ? incomingData.conversationId
              : typeof incomingData?.targetId === 'string'
                ? incomingData.targetId
                : null;
          const isInsideTargetChat = Boolean(
            convId &&
              AppState.currentState === 'active' &&
              pathnameRef.current.includes(`/chat/${convId}`),
          );
          if (convId) {
            void queryClient.invalidateQueries({
              queryKey: queryKeys.messages.list(convId),
            });
            void queryClient.invalidateQueries({
              queryKey: queryKeys.conversations.all,
            });
          }
          if (!isInsideTargetChat) {
            void upsertChatThreadNotificationFromData(incomingData).catch(
              (notificationError) => {
                setError(normalizeError(notificationError));
              },
            );
          }
        } else {
          const title = remoteMessage.notification?.title || incomingData?.title;
          const body = remoteMessage.notification?.body || incomingData?.body;
          if (title || body) {
            void displayRegularNotification({
              ...incomingData,
              title,
              body,
              messageId: remoteMessage.messageId,
            }).catch((notificationError) => {
              setError(normalizeError(notificationError));
            });
            // Update unread notification count badge
            queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unreadCount() });
          }
        }
      }
    });

    return unsubscribe;
  }, [appReady, queryClient]);

  // Handle Notifee display events & taps
  useEffect(() => {
    if (!appReady) return;
    const unsubscribe = notifee.onForegroundEvent(({ type, detail }) => {
      if (type !== EventType.PRESS && type !== EventType.ACTION_PRESS) {
        return;
      }

      const data = detail.notification?.data as NotificationData | undefined;

      // Handle interactive call action presses
      if (detail.pressAction?.id === 'answer_call') {
        const callId = data?.callId;
        const conversationId = data?.conversationId;
        if (typeof callId === 'string' && typeof conversationId === 'string') {
          // Hydrate incomingCall store so CallOverlay triggers the full join flow
          // (acceptCall REST + Stream join). We only have partial data from the
          // notification payload, so build a minimal CallSessionDTO.
          setIncomingCall({
            _id: callId,
            id: callId,
            conversationId,
            initiatorId: data?.callerId ?? '',
            type: data?.callType === 'video' ? CallType.VIDEO : CallType.AUDIO,
            status: CallSessionStatus.RINGING,
            participants: [],
          });
          setAutoAcceptCallId(callId);
          router.push('/chat/call');
        }
        if (detail.notification?.id) {
          void notifee.cancelNotification(detail.notification.id);
        }
        return;
      }

      if (detail.pressAction?.id === 'reject_call') {
        const callId = data?.callId;
        if (typeof callId === 'string') {
          void callService.rejectCall(callId).catch((err) => {
            console.error('[notifications] Failed to reject call in foreground:', err);
          });
        }
        if (detail.notification?.id) {
          void notifee.cancelNotification(detail.notification.id);
        }
        return;
      }

      const targetRoute = getNotificationRoute(data);
      if (targetRoute === '/chat/call') {
        const callId = data?.callId;
        const conversationId = data?.conversationId;
        if (typeof callId === 'string' && typeof conversationId === 'string') {
          setIncomingCall({
            _id: callId,
            id: callId,
            conversationId,
            initiatorId: data?.callerId ?? '',
            type: data?.callType === 'video' ? CallType.VIDEO : CallType.AUDIO,
            status: CallSessionStatus.RINGING,
            participants: [],
          });
        }
      }
      router.push(targetRoute as any);
    });

    let isMounted = true;
    let isResolvingPending = false;
    let pendingRerun = false;

    const resolvePendingActions = async (includeInitialNotification: boolean) => {
      if (!isMounted) return;
      if (isResolvingPending) {
        pendingRerun = true;
        return;
      }

      isResolvingPending = true;
      try {
        const [initialNotification, pendingNavigation, pendingCallAnswer, pendingCallReject] =
          await Promise.all([
            includeInitialNotification
              ? notifee.getInitialNotification()
              : Promise.resolve(null),
            consumePendingChatNavigation(),
            consumePendingCallAnswer(),
            consumePendingCallReject(),
          ]);

        if (!isMounted) return;

        if (pendingCallReject) {
          void callService.rejectCall(pendingCallReject.callId).catch((err) => {
            console.error('[notifications] Failed to flush deferred background reject:', err);
          });
        }

        // Highest priority: user tapped "Answer" while app was killed/background
        if (pendingCallAnswer) {
          setIncomingCall({
            _id: pendingCallAnswer.callId,
            id: pendingCallAnswer.callId,
            conversationId: pendingCallAnswer.conversationId,
            initiatorId: pendingCallAnswer.callerId ?? '',
            type:
              pendingCallAnswer.callType === 'video'
                ? CallType.VIDEO
                : CallType.AUDIO,
            status: CallSessionStatus.RINGING,
            participants: [],
          });
          setAutoAcceptCallId(pendingCallAnswer.callId);
          router.push('/chat/call');
          return;
        }

        const initialConversationId =
          await extractConversationIdFromInitialNotification(initialNotification);

        if (!isMounted) return;

        if (initialConversationId) {
          router.push(`/chat/${initialConversationId}`);
          return;
        }

        if (pendingNavigation?.conversationId) {
          router.push(`/chat/${pendingNavigation.conversationId}`);
          return;
        }

        // Also resolve initial navigation for regular notifications if launched via tap
        if (initialNotification?.notification?.data) {
          const data = initialNotification.notification.data as NotificationData | undefined;
          const isRejectedCallInitial =
            initialNotification.pressAction?.id === 'reject_call' ||
            (pendingCallReject && data?.callId === pendingCallReject.callId);
          if (isRejectedCallInitial) {
            return;
          }

          if (data && !isChatMessageNotificationData(data)) {
            const targetRoute = getNotificationRoute(data);
            if (targetRoute === '/chat/call') {
              const callId = data?.callId;
              const conversationId = data?.conversationId;
              if (typeof callId === 'string' && typeof conversationId === 'string') {
                setIncomingCall({
                  _id: callId,
                  id: callId,
                  conversationId,
                  initiatorId: data?.callerId ?? '',
                  type: data?.callType === 'video' ? CallType.VIDEO : CallType.AUDIO,
                  status: CallSessionStatus.RINGING,
                  participants: [],
                });
              }
            }
            router.push(targetRoute as any);
          }
        }
      } catch (err) {
        if (includeInitialNotification && isMounted) {
          setError(normalizeError(err));
        } else {
          console.error('[notifications] Failed to resolve background actions:', err);
        }
      } finally {
        isResolvingPending = false;
        if (pendingRerun && isMounted) {
          pendingRerun = false;
          void resolvePendingActions(false);
        }
      }
    };

    void resolvePendingActions(true);

    const appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        void resolvePendingActions(false);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
      appStateSubscription.remove();
    };
  }, [appReady, router]);

  // Sync Token and Auth transitions
  useEffect(() => {
    if (!isLoaded || !isSignedIn || !appReady) {
      return;
    }

    let isCancelled = false;

    const syncTokens = async () => {
      try {
        const registration = await registerForPushNotificationsAsync();

        if (!registration || isCancelled) {
          return;
        }

        setPushToken(registration.pushToken);
        setError(null);

        if (!isBackendCompatibleRegistration(registration)) {
          return;
        }

        if (registeredTokenRef.current === registration.pushToken) {
          return;
        }

        await notificationService.registerDeviceToken(
          buildBackendPayload(registration),
        );

        registeredTokenRef.current = registration.pushToken;
      } catch (registrationError) {
        if (!isCancelled) {
          setError(normalizeError(registrationError));
        }
      }
    };

    void syncTokens();

    // Listen to token refresh events from Firebase
    const messagingInstance = getMessagingSafely();
    const unsubscribeTokenRefresh = messagingInstance
      ? onTokenRefresh(messagingInstance, async (nextToken: string) => {
      if (!nextToken) {
        return;
      }

      setPushToken(nextToken);

      if (registeredTokenRef.current === nextToken) {
        return;
      }

      void notificationService
        .registerDeviceToken({
          token: nextToken,
          platform: Platform.OS as any,
          provider: 'fcm',
          appId,
          deviceId: Device.osBuildId ?? undefined,
          deviceName: Device.modelName ?? 'Device',
        })
        .then(() => {
          registeredTokenRef.current = nextToken;
          setError(null);
        })
        .catch((registrationError) => {
          setError(normalizeError(registrationError));
        });
    })
      : () => {};

    return () => {
      isCancelled = true;
      unsubscribeTokenRefresh();
    };
  }, [appReady, isLoaded, isSignedIn]);

  // Handle Sign Out token cleanup (Backend owns token invalidation upon session termination)
  useEffect(() => {
    if (!isLoaded || isSignedIn) {
      return;
    }

    registeredTokenRef.current = null;
    setPushToken(null);
  }, [isLoaded, isSignedIn]);

  const value = useMemo<NotificationContextValue>(
    () => ({
      pushToken,
      error,
    }),
    [error, pushToken],
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};
