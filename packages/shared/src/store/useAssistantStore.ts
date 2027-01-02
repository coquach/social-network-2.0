/**
 * Assistant Store
 * Coordinates cross-screen assistant overlay opening and 0-LLM proactive check-in seeding.
 */

import { create } from 'zustand';
import type { ProactiveCheckinContext } from '../types/chatbot.types';

interface AssistantStoreState {
  activeThreadId: string | null;
  pendingProactiveContext: ProactiveCheckinContext | null;
  pendingNudge: ProactiveCheckinContext | null;
  nudgeDismissVersion: number;
  openRequestSeq: number;
  setActiveThreadId: (threadId: string | null) => void;
  startNewThread: () => void;
  openWithProactiveContext: (context: ProactiveCheckinContext) => void;
  consumeProactiveContext: () => void;
  setPendingNudge: (context: ProactiveCheckinContext | null) => void;
  clearPendingNudge: () => void;
  bumpNudgeDismissVersion: () => void;
}

export const useAssistantStore = create<AssistantStoreState>((set) => ({
  activeThreadId: null,
  pendingProactiveContext: null,
  pendingNudge: null,
  nudgeDismissVersion: 0,
  openRequestSeq: 0,
  setActiveThreadId: (threadId) =>
    set({
      activeThreadId: threadId,
    }),
  startNewThread: () =>
    set({
      activeThreadId: 'new',
    }),
  openWithProactiveContext: (context) =>
    set((state) => ({
      pendingProactiveContext: context,
      pendingNudge: null,
      openRequestSeq: state.openRequestSeq + 1,
    })),
  consumeProactiveContext: () =>
    set({
      pendingProactiveContext: null,
    }),
  setPendingNudge: (context) =>
    set({
      pendingNudge: context,
    }),
  clearPendingNudge: () =>
    set({
      pendingNudge: null,
    }),
  bumpNudgeDismissVersion: () =>
    set((state) => ({
      nudgeDismissVersion: state.nudgeDismissVersion + 1,
    })),
}));

/**
 * Extracts a 0-LLM proactive check-in context from a notification item or payload.
 * Returns null when the notification does not carry proactive check-in content.
 */
export const extractProactiveCheckinContext = (
  notification: {
    _id?: string;
    type?: string;
    message?: string;
    payload?: unknown;
    metadata?: unknown;
    meta?: unknown;
  } | null | undefined,
): ProactiveCheckinContext | null => {
  if (
    !notification ||
    typeof notification.type !== 'string' ||
    notification.type.toLowerCase() !== 'proactive_intervention'
  ) {
    return null;
  }

  const payload =
    notification.payload && typeof notification.payload === 'object'
      ? (notification.payload as Record<string, unknown>)
      : null;
  const metadata =
    notification.metadata && typeof notification.metadata === 'object'
      ? (notification.metadata as Record<string, unknown>)
      : notification.meta && typeof notification.meta === 'object'
        ? (notification.meta as Record<string, unknown>)
        : null;

  const promptContext =
    (typeof metadata?.chatbotPromptContext === 'string' && metadata.chatbotPromptContext.trim()) ||
    (typeof payload?.chatbotPromptContext === 'string' && payload.chatbotPromptContext.trim()) ||
    (typeof notification.message === 'string' && notification.message.trim()) ||
    (typeof payload?.content === 'string' && payload.content.trim()) ||
    '';

  if (!promptContext) {
    return null;
  }

  const rawRiskLevel =
    (typeof metadata?.riskLevel === 'string' && metadata.riskLevel.trim()) ||
    (typeof payload?.riskLevel === 'string' && payload.riskLevel.trim()) ||
    undefined;

  return {
    interventionId:
      (typeof metadata?.interventionId === 'string' && metadata.interventionId.trim()) ||
      (typeof payload?.interventionId === 'string' && payload.interventionId.trim()) ||
      (typeof notification._id === 'string' ? notification._id : undefined),
    promptContext,
    ...(rawRiskLevel ? { riskLevel: rawRiskLevel.toUpperCase() } : {}),
  };
};
