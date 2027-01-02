import '@testing-library/jest-dom/vitest';
import React from 'react';
import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NotificationStatus,
  PolicySessionContext,
  useAssistantStore,
  type NotificationDTO,
} from '@repo/shared';
import * as shared from '@repo/shared';
import { AssistantFloatingButton } from '../assistant-floating-button';
import { AssistantInlineNudgeBanner } from '../assistant-inline-nudge-banner';
import {
  ASSISTANT_NUDGE_COPY,
  NUDGE_DISMISSED_STORAGE_PREFIX,
  NUDGE_MAX_AGE_MS,
  findLatestUnreadProactiveNudge,
  getDismissedNudgeIds,
  getNudgeKey,
  isNudgeMarkedReadInNotifications,
  markNudgeDismissed,
  resolveAssistantNudgeVariant,
} from '../assistant-nudge-utils';
import { useWebAssistantNudge } from '../use-assistant-nudge';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makePolicyWrapper(accepted: boolean) {
  const value = {
    policies: [
      {
        type: 'ai_assistant',
        version: '1.0',
        accepted,
        title: 'AI Policy',
      },
    ],
    appPending: [],
    aiPending: accepted ? [] : [{ type: 'ai_assistant', version: '1.0' }],
    statusError: null,
    submissionError: null,
    clearSubmissionError: vi.fn(),
    loading: false,
    submitting: false,
    revision: 0,
    refresh: vi.fn(),
    accept: vi.fn(),
  } as unknown as React.ContextType<typeof PolicySessionContext>;

  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <PolicySessionContext.Provider value={value}>
        {children}
      </PolicySessionContext.Provider>
    );
  };
}

describe('Assistant Nudge utilities & UI', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    useAssistantStore.setState({
      activeThreadId: null,
      pendingProactiveContext: null,
      pendingNudge: null,
      nudgeDismissVersion: 0,
      openRequestSeq: 0,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('selects fresh copy when user has no threads or is on an empty new thread', () => {
    expect(
      resolveAssistantNudgeVariant({
        hasExistingThreads: false,
        activeThreadId: null,
        historyMessageCount: 0,
      }),
    ).toBe('fresh');

    expect(
      resolveAssistantNudgeVariant({
        hasExistingThreads: true,
        activeThreadId: 'new',
        historyMessageCount: 0,
      }),
    ).toBe('fresh');

    expect(
      resolveAssistantNudgeVariant({
        hasExistingThreads: true,
        activeThreadId: 'thread-1',
        historyMessageCount: 4,
      }),
    ).toBe('activeThread');

    expect(
      resolveAssistantNudgeVariant({
        hasExistingThreads: true,
        activeThreadId: null,
        historyMessageCount: 0,
      }),
    ).toBe('activeThread');
  });

  it('finds latest unread proactive_intervention within 24h and ignores stale, invalid-date, or read items', () => {
    const now = Date.parse('2027-01-02T10:00:00.000Z');
    const notifications: NotificationDTO[] = [
      {
        _id: 'n-read',
        userId: 'u-1',
        type: 'proactive_intervention',
        message: 'Đã đọc rồi',
        payload: {},
        status: NotificationStatus.READ,
        isRead: true,
        createdAt: '2027-01-02T09:30:00.000Z',
        updatedAt: '2027-01-02T09:30:00.000Z',
      },
      {
        _id: 'n-bad-date',
        userId: 'u-1',
        type: 'proactive_intervention',
        message: 'Ngày không hợp lệ',
        payload: {},
        status: NotificationStatus.UNREAD,
        isRead: false,
        createdAt: 'not-a-date',
        updatedAt: 'not-a-date',
      },
      {
        _id: 'n-stale',
        userId: 'u-1',
        type: 'proactive_intervention',
        message: 'Quá 24h',
        payload: {},
        status: NotificationStatus.UNREAD,
        isRead: false,
        createdAt: new Date(now - NUDGE_MAX_AGE_MS - 60_000).toISOString(),
        updatedAt: new Date(now - NUDGE_MAX_AGE_MS - 60_000).toISOString(),
      },
      {
        _id: 'n-valid',
        userId: 'u-1',
        type: 'proactive_intervention',
        message: 'Mình ở đây lắng nghe bạn',
        payload: {},
        status: NotificationStatus.UNREAD,
        isRead: false,
        metadata: { interventionId: 'int-1', riskLevel: 'CRISIS' },
        createdAt: '2027-01-02T08:00:00.000Z',
        updatedAt: '2027-01-02T08:00:00.000Z',
      },
    ];

    const result = findLatestUnreadProactiveNudge(notifications, now);
    expect(result).toEqual({
      notificationId: 'n-valid',
      context: {
        interventionId: 'int-1',
        promptContext: 'Mình ở đây lắng nghe bạn',
        riskLevel: 'CRISIS',
      },
    });

    expect(
      isNudgeMarkedReadInNotifications(
        { interventionId: 'n-read', promptContext: 'Đã đọc rồi' },
        notifications,
      ),
    ).toBe(true);
    expect(
      isNudgeMarkedReadInNotifications(
        { interventionId: 'int-1', promptContext: 'Mình ở đây lắng nghe bạn' },
        notifications,
      ),
    ).toBe(false);
  });

  it('hashes fallback promptContext instead of storing raw wellness text and caps dismissed IDs at 50', () => {
    const rawPrompt = 'Tôi đang cảm thấy rất áp lực và kiệt sức';
    const key = getNudgeKey({ promptContext: rawPrompt });
    expect(key).toMatch(/^prompt:[0-9a-f]+$/);
    expect(key).not.toContain('áp lực');

    // Corrupted JSON in localStorage falls back cleanly to empty set
    window.localStorage.setItem(
      `${NUDGE_DISMISSED_STORAGE_PREFIX}user-corrupt`,
      '{broken-json',
    );
    expect(getDismissedNudgeIds('user-corrupt').size).toBe(0);

    // Cap at 50 entries
    for (let i = 0; i < 55; i += 1) {
      markNudgeDismissed('user-1', `int-${i}`);
    }
    const stored = getDismissedNudgeIds('user-1');
    expect(stored.size).toBe(50);
    expect(stored.has('int-0')).toBe(false);
    expect(stored.has('int-54')).toBe(true);
    expect(getDismissedNudgeIds('user-2').size).toBe(0);
  });

  it('renders Assistant Nudge beside floating button and handles accept/dismiss', async () => {
    const user = userEvent.setup();
    const onAccept = vi.fn();
    const onDismiss = vi.fn();
    const onClick = vi.fn();

    const { rerender } = render(
      <AssistantFloatingButton
        isOpen={false}
        onClick={onClick}
        nudge={{
          message: ASSISTANT_NUDGE_COPY.fresh,
          isCrisis: false,
          onAccept,
          onDismiss,
        }}
      />,
    );

    expect(screen.getByText('Góc nhỏ lắng nghe')).toBeInTheDocument();
    expect(screen.getByText(ASSISTANT_NUDGE_COPY.fresh)).toBeInTheDocument();

    await user.click(screen.getByText('Trò chuyện ngay'));
    expect(onAccept).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Đóng gợi ý' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);

    rerender(
      <AssistantFloatingButton
        isOpen={true}
        onClick={onClick}
        nudge={{
          message: ASSISTANT_NUDGE_COPY.activeThread,
          isCrisis: true,
          onAccept,
          onDismiss,
        }}
      />,
    );
    await waitFor(() => {
      expect(screen.queryByText('Góc nhỏ lắng nghe')).not.toBeInTheDocument();
    });
  });

  it('renders shared AssistantInlineNudgeBanner for both widget and workspace variants', async () => {
    const user = userEvent.setup();
    const onAccept = vi.fn();
    const onDismiss = vi.fn();

    render(
      <AssistantInlineNudgeBanner
        variant="workspace"
        isCrisis={true}
        onAccept={onAccept}
        onDismiss={onDismiss}
      />,
    );

    expect(
      screen.getByText(ASSISTANT_NUDGE_COPY.activeThread),
    ).toBeInTheDocument();
    await user.click(screen.getByText('Mở cuộc trò chuyện mới →'));
    expect(onAccept).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Đóng gợi ý' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  describe('useWebAssistantNudge hook', () => {
    it('blocks nudge when allowProactiveIntervention is false or AI policy is not accepted', () => {
      vi.spyOn(shared, 'useNotifications').mockReturnValue({
        data: undefined,
      } as ReturnType<typeof shared.useNotifications>);

      useAssistantStore.getState().setPendingNudge({
        interventionId: 'int-gate',
        promptContext: 'Bạn ổn không?',
      });

      // Policy accepted, proactive disabled -> blocked
      const { result: disabledRes } = renderHook(
        () =>
          useWebAssistantNudge({
            userId: 'u-1',
            enabled: true,
            allowProactiveIntervention: false,
          }),
        { wrapper: makePolicyWrapper(true) },
      );
      expect(disabledRes.current.activeNudge).toBeNull();

      // Proactive enabled, policy NOT accepted -> blocked
      const { result: unacceptedPolicyRes } = renderHook(
        () =>
          useWebAssistantNudge({
            userId: 'u-1',
            enabled: true,
            allowProactiveIntervention: true,
          }),
        { wrapper: makePolicyWrapper(false) },
      );
      expect(unacceptedPolicyRes.current.activeNudge).toBeNull();

      // Both enabled & accepted -> active
      const { result: allowedRes } = renderHook(
        () =>
          useWebAssistantNudge({
            userId: 'u-1',
            enabled: true,
            allowProactiveIntervention: true,
          }),
        { wrapper: makePolicyWrapper(true) },
      );
      expect(allowedRes.current.activeNudge).toEqual({
        interventionId: 'int-gate',
        promptContext: 'Bạn ổn không?',
      });
    });

    it('syncs dismissal across sibling hook instances (Sheet <-> Workspace) and clears read pendingNudge', () => {
      const nowIso = new Date().toISOString();
      const unreadNotif: NotificationDTO = {
        _id: 'n-sync',
        userId: 'u-1',
        type: 'proactive_intervention',
        message: 'Hôm nay bạn thế nào?',
        payload: {},
        metadata: { interventionId: 'int-sync' },
        status: NotificationStatus.UNREAD,
        isRead: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const notifSpy = vi.spyOn(shared, 'useNotifications').mockReturnValue({
        data: { pages: [{ data: [unreadNotif] }], pageParams: [undefined] },
      } as unknown as ReturnType<typeof shared.useNotifications>);

      const wrapper = makePolicyWrapper(true);

      // Simulate AssistantSheet (hidden while on /assistant) and AssistantWorkspace (active)
      const sheetHook = renderHook(
        ({ enabled }) =>
          useWebAssistantNudge({
            userId: 'u-1',
            enabled,
            allowProactiveIntervention: true,
          }),
        { wrapper, initialProps: { enabled: false } },
      );
      const workspaceHook = renderHook(
        () =>
          useWebAssistantNudge({
            userId: 'u-1',
            enabled: true,
            allowProactiveIntervention: true,
          }),
        { wrapper },
      );

      expect(workspaceHook.result.current.activeNudge?.interventionId).toBe(
        'int-sync',
      );

      // Dismiss from Workspace
      act(() => {
        workspaceHook.result.current.dismissNudge();
      });
      expect(workspaceHook.result.current.activeNudge).toBeNull();

      // Navigate back to Home -> AssistantSheet re-enables and MUST stay dismissed
      sheetHook.rerender({ enabled: true });
      expect(sheetHook.result.current.activeNudge).toBeNull();

      // Auto-clear pendingNudge when notification is marked read
      useAssistantStore.getState().setPendingNudge({
        interventionId: 'int-read-2',
        promptContext: 'Đang theo dõi',
      });
      notifSpy.mockReturnValue({
        data: {
          pages: [
            {
              data: [
                {
                  ...unreadNotif,
                  _id: 'n-read-2',
                  metadata: { interventionId: 'int-read-2' },
                  status: NotificationStatus.READ,
                  isRead: true,
                },
              ],
            },
          ],
          pageParams: [undefined],
        },
      } as unknown as ReturnType<typeof shared.useNotifications>);

      sheetHook.rerender({ enabled: true });
      expect(useAssistantStore.getState().pendingNudge).toBeNull();
    });
  });
});
