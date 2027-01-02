'use client';

import {
  type ProactiveCheckinContext,
  useAssistantStore,
  useNotifications,
  usePolicyStatus,
} from '@repo/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  NUDGE_DISMISSED_STORAGE_PREFIX,
  findLatestUnreadProactiveNudge,
  getDismissedNudgeIds,
  getNudgeKey,
  isNudgeMarkedReadInNotifications,
  markNudgeDismissed,
} from './assistant-nudge-utils';

interface UseWebAssistantNudgeOptions {
  userId: string | null | undefined;
  enabled: boolean;
  allowProactiveIntervention: boolean;
}

function isProactiveCheckinContext(
  value: unknown,
): value is ProactiveCheckinContext {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    'promptContext' in (value as Record<string, unknown>) &&
    typeof (value as { promptContext?: unknown }).promptContext === 'string'
  );
}

export function useWebAssistantNudge({
  userId,
  enabled,
  allowProactiveIntervention,
}: UseWebAssistantNudgeOptions) {
  const pendingNudge = useAssistantStore((s) => s.pendingNudge);
  const nudgeDismissVersion = useAssistantStore((s) => s.nudgeDismissVersion);
  const clearPendingNudge = useAssistantStore((s) => s.clearPendingNudge);
  const bumpNudgeDismissVersion = useAssistantStore(
    (s) => s.bumpNudgeDismissVersion,
  );

  const policySession = usePolicyStatus();
  const hasAcceptedAiPolicy = Boolean(
    policySession?.policies &&
      !policySession.statusError &&
      policySession.appPending.length === 0 &&
      policySession.aiPending.length === 0,
  );

  const [dismissedNudgeIds, setDismissedNudgeIds] = useState<Set<string>>(
    () => new Set(),
  );

  // Re-sync dismissed IDs on user change, re-enable (e.g. navigating back from /assistant),
  // sibling component dismissal, and cross-tab localStorage updates.
  useEffect(() => {
    setDismissedNudgeIds(userId ? getDismissedNudgeIds(userId) : new Set());
  }, [userId, enabled, nudgeDismissVersion]);

  useEffect(() => {
    if (typeof window === 'undefined' || !userId) return;
    const storageKey = `${NUDGE_DISMISSED_STORAGE_PREFIX}${userId}`;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) {
        setDismissedNudgeIds(getDismissedNudgeIds(userId));
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [userId]);

  const canShowNudge =
    enabled &&
    Boolean(userId) &&
    allowProactiveIntervention &&
    hasAcceptedAiPolicy;

  const { data: wellnessNotificationsData } = useNotifications(
    { category: 'WELLNESS', limit: 5 },
    { enabled: canShowNudge },
  );

  const wellnessNotifications = useMemo(
    () => wellnessNotificationsData?.pages.flatMap((page) => page.data) ?? [],
    [wellnessNotificationsData],
  );

  useEffect(() => {
    if (
      pendingNudge &&
      wellnessNotifications.length > 0 &&
      isNudgeMarkedReadInNotifications(pendingNudge, wellnessNotifications)
    ) {
      clearPendingNudge();
    }
  }, [pendingNudge, wellnessNotifications, clearPendingNudge]);

  const unreadWellnessNudge = useMemo(
    () => findLatestUnreadProactiveNudge(wellnessNotifications),
    [wellnessNotifications],
  );

  const candidateNudge = pendingNudge ?? unreadWellnessNudge?.context ?? null;

  const activeNudge = useMemo(() => {
    if (!canShowNudge || !candidateNudge) return null;
    const key = getNudgeKey(candidateNudge);
    if (key && dismissedNudgeIds.has(key)) return null;
    return candidateNudge;
  }, [canShowNudge, candidateNudge, dismissedNudgeIds]);

  const dismissNudge = useCallback(
    (target?: ProactiveCheckinContext | null) => {
      const ctx = isProactiveCheckinContext(target) ? target : activeNudge;
      if (ctx && userId) {
        const key = getNudgeKey(ctx);
        setDismissedNudgeIds(markNudgeDismissed(userId, key));
        bumpNudgeDismissVersion();
      }
      clearPendingNudge();
    },
    [activeNudge, bumpNudgeDismissVersion, clearPendingNudge, userId],
  );

  return {
    activeNudge,
    dismissNudge,
  };
}
