/**
 * FCM Provider
 * Handles Firebase Cloud Messaging setup and token registration
 */

'use client';

import { useAuth } from '@clerk/nextjs';
import { useQueryClient } from '@tanstack/react-query';
import {
  type NotificationDTO,
  NotificationStatus,
  extractProactiveCheckinContext,
  getNotificationRoute,
  resolveNotificationDisplay,
  useAssistantStore,
  useNotificationStore,
} from '@repo/shared';
import { useEffect, useRef, useState } from 'react';
import {
  registerFCMToken,
  setupForegroundMessageListener,
} from '../../lib/fcm-service';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { NotificationAvatar } from '@/components/notification-avatar';
import { NotificationModerationDialog } from '@/components/notification-moderation-dialog';
import { NotificationWellnessDialog } from '@/components/notification-wellness-dialog';

function parseMetadataField(raw: unknown): Record<string, unknown> | undefined {
  if (!raw) return undefined;
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export const FCMProvider = ({ children }: { children: React.ReactNode }) => {
  const { isSignedIn, userId } = useAuth();
  const queryClient = useQueryClient();
  const { addNotification } = useNotificationStore();
  const setPendingNudge = useAssistantStore((s) => s.setPendingNudge);
  const clearPendingNudge = useAssistantStore((s) => s.clearPendingNudge);
  const registeredUserIdRef = useRef<string | null>(null);
  const router = useRouter();
  const [moderationNotif, setModerationNotif] =
    useState<NotificationDTO | null>(null);
  const [wellnessNotif, setWellnessNotif] =
    useState<NotificationDTO | null>(null);

  // Helper function to play sound
  const playSound = () => {
    try {
      const audio = new Audio('/sounds/notification.mp3');
      audio.play().catch((err) => {
        console.warn(
          'Could not play notification sound. User interaction may be required:',
          err,
        );
      });
    } catch (e) {
      console.error('Error playing sound:', e);
    }
  };

  useEffect(() => {
    if (!isSignedIn || !userId) {
      // Clerk session is already terminated when isSignedIn flips to false, so
      // calling DELETE here would fail with 401; reset local state and let the
      // next authenticated account re-register/claim the browser token.
      registeredUserIdRef.current = null;
      clearPendingNudge();
      return;
    }

    let isCancelled = false;

    // Register FCM token once per authenticated userId
    if (registeredUserIdRef.current !== userId) {
      void registerFCMToken().then((success) => {
        if (success && !isCancelled) {
          registeredUserIdRef.current = userId;
          if (process.env.NODE_ENV !== 'production') {
            console.log('✅ FCM initialized and token registered');
          }
        }
      });
    }

    // Setup foreground message listener
    const unsubscribe = setupForegroundMessageListener((payload) => {
      console.log('🔔 New notification received:', payload);

      const rawData = (payload.data ?? {}) as Record<string, string | undefined>;
      const parsedMetadata = parseMetadataField(rawData.metadata);
      const nowIso = new Date().toISOString();

      const notificationData: NotificationDTO = {
        _id: rawData.notificationId || `temp-${Date.now()}`,
        userId: rawData.userId || '',
        type: rawData.type || 'base_noti',
        category: rawData.category,
        severity: rawData.severity,
        title: rawData.title || payload.notification?.title,
        message:
          rawData.message || payload.notification?.body || rawData.body || '',
        actionUrl: rawData.actionUrl,
        metadata: parsedMetadata,
        status: NotificationStatus.UNREAD,
        isRead: false,
        createdAt: rawData.sentAt || nowIso,
        updatedAt: nowIso,
        payload: {
          ...rawData,
          actorAvatar: rawData.actorAvatar || payload.notification?.icon,
        },
      };

      // ✅ Add to store for instant display in dropdown
      try {
        if (payload.data) {
          addNotification(notificationData);
        }
      } catch (error) {
        console.error('Failed to parse notification payload:', error);
      }

      // ✅ Background sync: Fetch full data from server to ensure consistency
      queryClient.invalidateQueries({
        queryKey: ['notifications'],
      });

      setTimeout(() => {
        queryClient.refetchQueries({
          queryKey: ['notifications'],
          type: 'active',
        });
      }, 500);

      // ✅ Display Custom UI Toast & Play Sound
      if (payload.notification || payload.data) {
        playSound();

        const display = resolveNotificationDisplay(notificationData);
        const targetUrl = getNotificationRoute(notificationData, 'web');
        const proactiveCtx = extractProactiveCheckinContext(notificationData);

        if (proactiveCtx) {
          setPendingNudge(proactiveCtx);
        }

        toast.custom(
          (t) => (
            <div
              className="pointer-events-auto flex w-[360px] max-w-full items-start gap-3 rounded-2xl bg-white p-3.5 shadow-xl shadow-slate-200/60 border border-slate-100 transition-all hover:bg-slate-50/80 cursor-pointer dark:bg-card dark:border-border dark:hover:bg-slate-700"
              onClick={() => {
                toast.dismiss(t);

                if (display.isContentBlocked) {
                  setModerationNotif(notificationData);
                  return;
                }

                if (display.isProactiveIntervention) {
                  setWellnessNotif(notificationData);
                  return;
                }

                if (targetUrl) {
                  router.push(targetUrl);
                }
              }}
            >
              <NotificationAvatar
                display={display}
                alt={display.displayTitle}
              />

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-[13px] font-semibold text-slate-800 leading-snug line-clamp-1 dark:text-foreground">
                    {display.displayTitle}
                  </p>
                  {display.isCrisis && (
                    <span className="shrink-0 rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-rose-700">
                      Khẩn cấp
                    </span>
                  )}
                </div>
                {display.displayMessage && (
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-2 mt-0.5 dark:text-muted-foreground">
                    {display.displayMessage}
                  </p>
                )}
              </div>

              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={(e) => {
                  e.stopPropagation();
                  toast.dismiss(t);
                }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer dark:hover:bg-white/[0.08] dark:hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ),
          {
            duration: display.isCrisis ? 10000 : 5000,
            position: display.isProactiveIntervention
              ? 'top-right'
              : 'bottom-right',
          },
        );
      }
    });

    return () => {
      isCancelled = true;
      unsubscribe?.();
    };
  }, [
    isSignedIn,
    userId,
    queryClient,
    addNotification,
    router,
    setPendingNudge,
    clearPendingNudge,
  ]);

  return (
    <>
      {children}
      <NotificationModerationDialog
        notif={moderationNotif}
        open={Boolean(moderationNotif)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setModerationNotif(null);
        }}
      />
      <NotificationWellnessDialog
        notif={wellnessNotif}
        open={Boolean(wellnessNotif)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setWellnessNotif(null);
        }}
      />
    </>
  );
};
