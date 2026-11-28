import '@testing-library/jest-dom/vitest';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AiAssistantPolicy,
  chatbotService,
  filterAssistantNavigateActions,
  friendService,
  groupService,
  type AssistantNavigateAction,
  type AssistantProposeAction,
  type AssistantShowCardAction,
} from '@repo/shared';
import { toast } from 'sonner';
import { ActionConfirmationCard } from '../action-confirmation-card';
import { AssistantActionButtons } from '../assistant-action-buttons';
import { AssistantCards } from '../assistant-cards';
import { AssistantPolicyBanner } from '../assistant-policy-banner';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
  const view = render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
  return { ...view, queryClient, invalidateSpy };
}

describe('Web Chatbot UI automation tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('AssistantCards (Interactive Mini Cards)', () => {
    it('executes one-tap inline Tier A send_friend_request, keeps chat open, and invalidates friend caches', async () => {
      const user = userEvent.setup();
      const onNavigate = vi.fn();
      const sendSpy = vi
        .spyOn(friendService, 'sendFriendRequest')
        .mockResolvedValueOnce(undefined);

      const cards: AssistantShowCardAction[] = [
        {
          type: 'show_card',
          id: 'card-friend-1',
          label: 'Xem trang cá nhân',
          payload: {
            cardType: 'profile',
            title: 'Nguyễn Văn A',
            subtitle: '@nguyenvana',
            actionUrl: '/profile/user-1',
            actionLabel: 'Xem trang cá nhân',
            metadata: {
              userId: 'user-1',
              entityId: 'user-1',
              interactionMode: 'inline_tier_a',
              inlineAction: 'send_friend_request',
            },
          },
        },
      ];

      const { invalidateSpy } = renderWithQueryClient(
        <AssistantCards cards={cards} onNavigate={onNavigate} />,
      );

      const ctaButton = screen.getByRole('button', { name: 'Kết bạn' });
      await user.click(ctaButton);

      await waitFor(() => {
        expect(screen.getByText('Đã gửi lời mời')).toBeInTheDocument();
      });

      expect(sendSpy).toHaveBeenCalledWith('user-1');
      expect(onNavigate).not.toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalled();
      expect(invalidateSpy).toHaveBeenCalled();

      // Clicking the card body navigates to the profile detail page
      await user.click(
        screen.getByRole('button', { name: 'Xem trang cá nhân Nguyễn Văn A' }),
      );
      expect(onNavigate).toHaveBeenCalledWith('/profile/user-1');
    });

    it('falls back from requestToJoinGroup to acceptGroupInvite on 409 for group cards', async () => {
      const user = userEvent.setup();
      const joinSpy = vi
        .spyOn(groupService, 'requestToJoinGroup')
        .mockRejectedValueOnce({ response: { status: 409 } });
      const acceptInviteSpy = vi
        .spyOn(groupService, 'acceptGroupInvite')
        .mockResolvedValueOnce(true);

      const cards: AssistantShowCardAction[] = [
        {
          type: 'show_card',
          id: 'card-group-1',
          label: 'Xem nhóm',
          payload: {
            cardType: 'group',
            title: 'CLB Thiền Chánh Niệm',
            subtitle: '120 thành viên',
            actionUrl: '/groups/group-99',
            actionLabel: 'Xem nhóm',
            metadata: {
              groupId: 'group-99',
              entityId: 'group-99',
              interactionMode: 'inline_tier_a',
              inlineAction: 'join_group',
            },
          },
        },
      ];

      renderWithQueryClient(
        <AssistantCards cards={cards} onNavigate={vi.fn()} />,
      );

      await user.click(screen.getByRole('button', { name: 'Tham gia' }));

      await waitFor(() => {
        expect(screen.getByText('Đã gửi yêu cầu')).toBeInTheDocument();
      });

      expect(joinSpy).toHaveBeenCalledWith('group-99');
      expect(acceptInviteSpy).toHaveBeenCalledWith('group-99');
    });

    it('shows retry button on transient error and succeeds on retry', async () => {
      const user = userEvent.setup();
      const acceptSpy = vi
        .spyOn(friendService, 'acceptFriendRequest')
        .mockRejectedValueOnce({ status: 500, message: 'Server error' })
        .mockResolvedValueOnce(undefined);

      const cards: AssistantShowCardAction[] = [
        {
          type: 'show_card',
          id: 'card-req-1',
          label: 'Xem trang cá nhân',
          payload: {
            cardType: 'profile',
            title: 'Trần Thị B',
            actionUrl: '/profile/user-2',
            metadata: {
              entityId: 'user-2',
              interactionMode: 'inline_tier_a',
              inlineAction: 'accept_friend_request',
            },
          },
        },
      ];

      renderWithQueryClient(
        <AssistantCards cards={cards} onNavigate={vi.fn()} />,
      );

      await user.click(screen.getByRole('button', { name: 'Chấp nhận' }));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
      });
      expect(toast.error).toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Thử lại' }));

      await waitFor(() => {
        expect(screen.getByText('Đã kết bạn')).toBeInTheDocument();
      });
      expect(acceptSpy).toHaveBeenCalledTimes(2);
    });

    it('renders view_only cards (e.g. destructive Tier B requests) with navigation CTA only', async () => {
      const user = userEvent.setup();
      const onNavigate = vi.fn();
      const cards: AssistantShowCardAction[] = [
        {
          type: 'show_card',
          id: 'card-view-only',
          label: 'Xem trang cá nhân',
          payload: {
            cardType: 'profile',
            title: 'Người dùng C',
            actionUrl: '/profile/user-3',
            actionLabel: 'Xem trang cá nhân',
            metadata: {
              entityId: 'user-3',
              interactionMode: 'view_only',
              inlineAction: null,
            },
          },
        },
      ];

      renderWithQueryClient(
        <AssistantCards cards={cards} onNavigate={onNavigate} />,
      );

      expect(screen.queryByRole('button', { name: 'Kết bạn' })).not.toBeInTheDocument();
      const viewBtn = screen.getByRole('button', { name: 'Xem trang cá nhân' });
      await user.click(viewBtn);
      expect(onNavigate).toHaveBeenCalledWith('/profile/user-3');
    });
  });

  describe('AssistantActionButtons (Secondary Nav & Policy Deduplication)', () => {
    const actions: AssistantNavigateAction[] = [
      {
        type: 'navigate',
        id: 'nav-privacy',
        label: 'Cài đặt Quyền riêng tư',
        payload: { destinationId: 'settings.privacy' },
      },
      {
        type: 'navigate',
        id: 'nav-friends',
        label: 'Lời mời kết bạn',
        payload: { destinationId: 'friends.requests' },
      },
    ];

    it('hides settings.privacy when user_restricted banner is visible and renders secondary footer style with cards', async () => {
      const user = userEvent.setup();
      const onNavigate = vi.fn();
      vi.spyOn(chatbotService, 'recordActionClick').mockResolvedValue(true);

      const filtered = filterAssistantNavigateActions(actions, 'user_restricted');
      render(
        <AssistantActionButtons
          actions={filtered}
          variant="secondary"
          onNavigate={onNavigate}
        />,
      );

      expect(screen.queryByText(/Cài đặt Quyền riêng tư/)).not.toBeInTheDocument();
      const linkBtn = screen.getByRole('button', {
        name: 'Xem tất cả tại Lời mời kết bạn',
      });
      await user.click(linkBtn);
      expect(onNavigate).toHaveBeenCalledWith('/friends/requests');
    });
  });

  describe('AssistantPolicyBanner (RESTRICTED -> FULL + Retry)', () => {
    it('toggles from RESTRICTED to FULL and lets user click retry button', async () => {
      const user = userEvent.setup();
      const onRetryPrompt = vi.fn();
      const onToggleFullPolicy = vi.fn().mockResolvedValue(undefined);

      const { rerender } = render(
        <AssistantPolicyBanner
          bannerState="user_restricted"
          showRetryAfterGrant={false}
          userAiPolicy={AiAssistantPolicy.RESTRICTED}
          isUpdatingProfile={false}
          isResponding={false}
          onToggleFullPolicy={onToggleFullPolicy}
          onRetryPrompt={onRetryPrompt}
        />,
      );

      expect(screen.getByText('Chế độ Riêng tư tối đa đang bật')).toBeInTheDocument();
      await user.click(
        screen.getByRole('switch', { name: 'Cho phép Trợ lý AI truy cập dữ liệu' }),
      );
      expect(onToggleFullPolicy).toHaveBeenCalledWith(true);

      // Re-render after policy updated to FULL
      rerender(
        <AssistantPolicyBanner
          bannerState={null}
          showRetryAfterGrant={true}
          userAiPolicy={AiAssistantPolicy.FULL}
          isUpdatingProfile={false}
          isResponding={false}
          onToggleFullPolicy={onToggleFullPolicy}
          onRetryPrompt={onRetryPrompt}
        />,
      );

      expect(screen.getByText('Đã bật chế độ Đầy đủ tính năng')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Thử lại câu hỏi vừa rồi' }));
      expect(onRetryPrompt).toHaveBeenCalledTimes(1);
    });
  });

  describe('ActionConfirmationCard (Global Account Action)', () => {
    it('executes mark_all_notifications_read (category: account) and invokes onExecuted', async () => {
      const user = userEvent.setup();
      const onExecuted = vi.fn();
      const executeSpy = vi
        .spyOn(chatbotService, 'executeAction')
        .mockResolvedValueOnce({
          success: true,
          actionName: 'mark_all_notifications_read',
          message: 'Đã đánh dấu tất cả thông báo là đã đọc!',
        });

      const proposals: AssistantProposeAction[] = [
        {
          type: 'propose_action',
          id: 'prop-notif-1',
          label: 'Đánh dấu đã đọc',
          payload: {
            actionName: 'mark_all_notifications_read',
            title: 'Đánh dấu tất cả thông báo đã đọc',
            description: 'Đánh dấu toàn bộ thông báo chưa đọc thành đã đọc.',
            params: {},
            idempotencyKey: 'idem-notif-1',
            proposalToken: 'signed-token-123',
            conversationId: 'conv-1',
            category: 'account',
            confirmLabel: 'Đánh dấu đã đọc',
            cancelLabel: 'Hủy',
          },
        },
      ];

      render(
        <ActionConfirmationCard
          proposals={proposals}
          conversationId="conv-1"
          onExecuted={onExecuted}
        />,
      );

      await user.click(screen.getByRole('button', { name: 'Đánh dấu đã đọc' }));

      await waitFor(() => {
        expect(
          screen.getByText('Đã đánh dấu tất cả thông báo là đã đọc!'),
        ).toBeInTheDocument();
      });

      expect(executeSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          actionName: 'mark_all_notifications_read',
          proposalToken: 'signed-token-123',
          conversationId: 'conv-1',
        }),
      );
      expect(onExecuted).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          actionName: 'mark_all_notifications_read',
        }),
      );
    });
  });
});
