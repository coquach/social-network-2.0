import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  executeInlineCardAction,
  filterAssistantNavigateActions,
  findLatestPolicyBlockedRetryTarget,
  getPolicyBlockBannerState,
  getQueryKeysToInvalidateForAssistantAction,
  isAlreadyCompletedInlineActionError,
  isNonRetryableProposalError,
  isProposeAction,
  resolveCardInteraction,
  resolveProposalExecutionContext,
} from '../actions';
import { extractProactiveCheckinContext, useAssistantStore } from '../../store/useAssistantStore';
import { getNotificationRoute } from '../../utils/notification-routes';
import type {
  AssistantNavigateAction,
  AssistantProposeAction,
  AssistantShowCardAction,
} from '../../types/chatbot.types';

const makeProposal = (
  overrides: Partial<AssistantProposeAction['payload']> = {},
): AssistantProposeAction => ({
  type: 'propose_action',
  id: 'prop-1',
  label: 'Confirm',
  payload: {
    actionName: 'join_group',
    title: 'Join group',
    description: 'Join test group',
    params: { groupId: 'g-1' },
    idempotencyKey: 'idem-1',
    ...overrides,
  },
});

describe('Chatbot hardening shared helpers', () => {
  it('accepts null/undefined proposalToken and conversationId in isProposeAction for legacy compatibility', () => {
    expect(isProposeAction(makeProposal())).toBe(true);
    expect(
      isProposeAction({
        ...makeProposal(),
        payload: {
          ...makeProposal().payload,
          proposalToken: null,
          conversationId: null,
        },
      }),
    ).toBe(true);
    expect(
      isProposeAction({
        ...makeProposal(),
        payload: {
          ...makeProposal().payload,
          proposalToken: 123,
        },
      }),
    ).toBe(false);
  });

  it('resolves proposal execution context, rejects missing token, expired token, and "new" conversationId', () => {
    const valid = resolveProposalExecutionContext(
      makeProposal({
        proposalToken: 'tok-123',
        conversationId: 'conv-1',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    );
    expect(valid.canExecute).toBe(true);
    expect(valid.proposalToken).toBe('tok-123');
    expect(valid.conversationId).toBe('conv-1');

    const fallbackConv = resolveProposalExecutionContext(
      makeProposal({ proposalToken: 'tok-123' }),
      'conv-fallback',
    );
    expect(fallbackConv.canExecute).toBe(true);
    expect(fallbackConv.conversationId).toBe('conv-fallback');

    const newDraftConv = resolveProposalExecutionContext(
      makeProposal({ proposalToken: 'tok-123' }),
      'new',
    );
    expect(newDraftConv.canExecute).toBe(false);
    expect(newDraftConv.conversationId).toBeUndefined();

    const missingToken = resolveProposalExecutionContext(makeProposal(), 'conv-1');
    expect(missingToken.canExecute).toBe(false);
    expect(missingToken.isMissingToken).toBe(true);

    const expired = resolveProposalExecutionContext(
      makeProposal({
        proposalToken: 'tok-123',
        conversationId: 'conv-1',
        expiresAt: new Date(Date.now() - 1_000).toISOString(),
      }),
    );
    expect(expired.canExecute).toBe(false);
    expect(expired.isExpired).toBe(true);
  });

  it('classifies 400/401/403/410 as non-retryable proposal errors', () => {
    expect(isNonRetryableProposalError({ status: 400 })).toBe(true);
    expect(isNonRetryableProposalError({ status: 401 })).toBe(true);
    expect(isNonRetryableProposalError({ response: { status: 403 } })).toBe(true);
    expect(isNonRetryableProposalError({ response: { status: 410 } })).toBe(true);
    expect(isNonRetryableProposalError({ response: { status: 500 } })).toBe(false);
    expect(isNonRetryableProposalError(new Error('Network error'))).toBe(false);
  });

  it('decouples policyBlocked banner state from client-side aiPolicy', () => {
    expect(
      getPolicyBlockBannerState('Any reply', { policyBlocked: true }, 'FULL'),
    ).toBe('server_degraded');
    expect(
      getPolicyBlockBannerState('Any reply', { policyBlocked: true }, 'RESTRICTED'),
    ).toBe('user_restricted');
    expect(
      getPolicyBlockBannerState('Any reply', { policyBlocked: false }, 'FULL'),
    ).toBeNull();
    expect(
      getPolicyBlockBannerState(undefined as unknown as string, {}, 'RESTRICTED'),
    ).toBeNull();
  });
});

describe('Proactive check-in store & notification routing', () => {
  beforeEach(() => {
    useAssistantStore.setState({
      pendingProactiveContext: null,
      pendingNudge: null,
      openRequestSeq: 0,
    });
  });

  it('extracts proactive check-in context and updates assistant store', () => {
    const ctx = extractProactiveCheckinContext({
      _id: 'notif-1',
      type: 'proactive_intervention',
      payload: {
        chatbotPromptContext: 'Hôm nay bạn cảm thấy thế nào?',
      },
    });
    expect(ctx).toEqual({
      interventionId: 'notif-1',
      promptContext: 'Hôm nay bạn cảm thấy thế nào?',
    });

    const crisisCtx = extractProactiveCheckinContext({
      _id: 'notif-crisis',
      type: 'proactive_intervention',
      metadata: {
        interventionId: 'int-99',
        riskLevel: 'crisis',
        chatbotPromptContext: 'Mình luôn ở đây lắng nghe bạn.',
      },
    });
    expect(crisisCtx).toEqual({
      interventionId: 'int-99',
      promptContext: 'Mình luôn ở đây lắng nghe bạn.',
      riskLevel: 'CRISIS',
    });

    expect(extractProactiveCheckinContext({ _id: 'n-2', type: 'reaction' })).toBeNull();

    useAssistantStore.getState().setPendingNudge(crisisCtx!);
    expect(useAssistantStore.getState().pendingNudge).toEqual(crisisCtx);

    useAssistantStore.getState().openWithProactiveContext(ctx!);
    expect(useAssistantStore.getState().pendingProactiveContext).toEqual(ctx);
    expect(useAssistantStore.getState().pendingNudge).toBeNull();
    expect(useAssistantStore.getState().openRequestSeq).toBe(1);

    useAssistantStore.getState().consumeProactiveContext();
    expect(useAssistantStore.getState().pendingProactiveContext).toBeNull();

    useAssistantStore.getState().setPendingNudge(ctx!);
    useAssistantStore.getState().clearPendingNudge();
    expect(useAssistantStore.getState().pendingNudge).toBeNull();
  });

  it('routes proactive_intervention notifications for web and native', () => {
    expect(getNotificationRoute({ type: 'proactive_intervention' }, 'web')).toBe('/emotions');
    expect(getNotificationRoute({ type: 'proactive_intervention' }, 'native')).toBe('/(main)/sentiment');
  });
});

const makeCard = (
  overrides: Partial<AssistantShowCardAction['payload']> = {},
): AssistantShowCardAction => ({
  type: 'show_card',
  id: 'card-1',
  label: 'Xem trang cá nhân',
  payload: {
    cardType: 'profile',
    title: 'Nguyen Van A',
    subtitle: '@nguyenvana',
    actionUrl: '/profile/u-1',
    metadata: {
      userId: 'u-1',
      entityId: 'u-1',
      interactionMode: 'inline_tier_a',
      inlineAction: 'send_friend_request',
    },
    ...overrides,
  },
});

describe('Interactive Mini Cards & Policy Gate shared helpers', () => {
  it('resolves inline_tier_a interaction metadata and falls back to view_only for destructive or missing metadata', () => {
    const sendCard = resolveCardInteraction(makeCard());
    expect(sendCard).toEqual({
      interactionMode: 'inline_tier_a',
      inlineAction: 'send_friend_request',
      entityId: 'u-1',
      ctaLabel: 'Kết bạn',
      doneLabel: 'Đã gửi lời mời',
    });

    const acceptCard = resolveCardInteraction(
      makeCard({
        metadata: {
          userId: 'u-2',
          interactionMode: 'inline_tier_a',
          inlineAction: 'accept_friend_request',
        },
      }),
    );
    expect(acceptCard.interactionMode).toBe('inline_tier_a');
    expect(acceptCard.entityId).toBe('u-2');
    expect(acceptCard.ctaLabel).toBe('Chấp nhận');

    const groupCard = resolveCardInteraction(
      makeCard({
        cardType: 'group',
        metadata: {
          groupId: 'g-9',
          interactionMode: 'inline_tier_a',
          inlineAction: 'join_group',
        },
      }),
    );
    expect(groupCard.interactionMode).toBe('inline_tier_a');
    expect(groupCard.entityId).toBe('g-9');
    expect(groupCard.ctaLabel).toBe('Tham gia');

    const viewOnlyCard = resolveCardInteraction(
      makeCard({
        metadata: {
          entityId: 'u-1',
          interactionMode: 'view_only',
          inlineAction: null,
        },
      }),
    );
    expect(viewOnlyCard.interactionMode).toBe('view_only');
    expect(viewOnlyCard.inlineAction).toBeNull();
    expect(viewOnlyCard.ctaLabel).toBeNull();

    const unsupportedActionCard = resolveCardInteraction(
      makeCard({
        metadata: {
          entityId: 'u-1',
          interactionMode: 'inline_tier_a',
          inlineAction: 'block_user',
        },
      }),
    );
    expect(unsupportedActionCard.interactionMode).toBe('view_only');
  });

  it('executes inline Tier A actions, falls back to acceptGroupInvite on 400/409, and maps conflict errors softly', async () => {
    const deps = {
      sendFriendRequest: vi.fn().mockResolvedValue({}),
      acceptFriendRequest: vi.fn().mockResolvedValue({}),
      requestToJoinGroup: vi.fn().mockResolvedValue({}),
      acceptGroupInvite: vi.fn().mockResolvedValue(true),
    };

    const sendRes = await executeInlineCardAction('send_friend_request', 'u-1', deps);
    expect(deps.sendFriendRequest).toHaveBeenCalledWith('u-1');
    expect(sendRes.status).toBe('success');

    const acceptRes = await executeInlineCardAction('accept_friend_request', 'u-2', deps);
    expect(deps.acceptFriendRequest).toHaveBeenCalledWith('u-2');
    expect(acceptRes.status).toBe('success');

    // join_group fallback to acceptGroupInvite when requestToJoinGroup returns 400/409
    deps.requestToJoinGroup.mockRejectedValueOnce({ response: { status: 409 } });
    const inviteRes = await executeInlineCardAction('join_group', 'g-1', deps);
    expect(deps.requestToJoinGroup).toHaveBeenCalledWith('g-1');
    expect(deps.acceptGroupInvite).toHaveBeenCalledWith('g-1');
    expect(inviteRes.status).toBe('success');

    // Idempotent conflict maps to already_done without throwing
    deps.sendFriendRequest.mockRejectedValueOnce({ status: 409 });
    const conflictRes = await executeInlineCardAction('send_friend_request', 'u-3', deps);
    expect(conflictRes.status).toBe('already_done');

    // Transient 500 error rethrows
    deps.acceptFriendRequest.mockRejectedValueOnce({ status: 500, message: 'Server error' });
    await expect(
      executeInlineCardAction('accept_friend_request', 'u-4', deps),
    ).rejects.toMatchObject({ status: 500 });
  });

  it('classifies conflict and Vietnamese already-completed messages cleanly', () => {
    expect(isAlreadyCompletedInlineActionError({ status: 409 })).toBe(true);
    expect(isAlreadyCompletedInlineActionError(new Error('Friend request already sent'))).toBe(true);
    expect(isAlreadyCompletedInlineActionError(new Error('Bạn đã tham gia nhóm này'))).toBe(true);
    expect(isAlreadyCompletedInlineActionError({ status: 500, message: 'Timeout' })).toBe(false);
  });

  it('returns expected React Query invalidation keys for assistant actions', () => {
    expect(getQueryKeysToInvalidateForAssistantAction('mark_all_notifications_read').length).toBeGreaterThanOrEqual(2);
    expect(getQueryKeysToInvalidateForAssistantAction('send_friend_request').length).toBeGreaterThanOrEqual(2);
    expect(getQueryKeysToInvalidateForAssistantAction('accept_friend_request').length).toBeGreaterThanOrEqual(2);
    expect(getQueryKeysToInvalidateForAssistantAction('join_group').length).toBeGreaterThanOrEqual(3);
    expect(getQueryKeysToInvalidateForAssistantAction('unknown_action')).toEqual([]);
  });

  it('filters redundant settings.privacy navigation action only when user_restricted banner is visible', () => {
    const actions: AssistantNavigateAction[] = [
      {
        type: 'navigate',
        id: 'nav-1',
        label: 'Cài đặt Quyền riêng tư',
        payload: { destinationId: 'settings.privacy' },
      },
      {
        type: 'navigate',
        id: 'nav-2',
        label: 'Lời mời kết bạn',
        payload: { destinationId: 'friends.requests' },
      },
    ];

    expect(filterAssistantNavigateActions(actions, 'user_restricted')).toHaveLength(1);
    expect(filterAssistantNavigateActions(actions, 'user_restricted')[0].payload.destinationId).toBe(
      'friends.requests',
    );
    expect(filterAssistantNavigateActions(actions, null, true)).toHaveLength(1);
    expect(filterAssistantNavigateActions(actions, 'server_degraded')).toHaveLength(2);
    expect(filterAssistantNavigateActions(actions, null)).toHaveLength(2);
  });

  it('does not flip historical user-restricted policy-guard messages into server_degraded after enabling FULL', () => {
    expect(
      getPolicyBlockBannerState(
        'Tài khoản của bạn hiện đang bật chế độ **Riêng tư tối đa (RESTRICTED)**...',
        { policyBlocked: true, model: 'policy-guard' },
        'FULL',
      ),
    ).toBeNull();
    expect(
      getPolicyBlockBannerState(
        'Tài khoản đang bật chế độ Riêng tư tối đa',
        { policyBlocked: true },
        'FULL',
      ),
    ).toBeNull();
    expect(
      getPolicyBlockBannerState(
        'Hệ thống tạm giới hạn truy cập',
        { policyBlocked: true, model: 'llama-3.3' },
        'FULL',
      ),
    ).toBe('server_degraded');
  });

  it('finds the latest policy-blocked assistant message and its preceding user prompt', () => {
    const messages = [
      { id: 'u1', role: 'user', content: 'Chào bạn' },
      { id: 'a1', role: 'assistant', content: 'Chào bạn!', metadata: {} },
      { id: 'u2', role: 'user', content: 'Xem lời mời kết bạn của mình' },
      {
        id: 'a2',
        role: 'assistant',
        content: 'Tài khoản đang bật chế độ Riêng tư tối đa...',
        metadata: { policyBlocked: true },
      },
    ];

    // Works while still RESTRICTED and right after toggling to FULL
    expect(findLatestPolicyBlockedRetryTarget(messages, 'RESTRICTED')).toEqual({
      messageId: 'a2',
      userPrompt: 'Xem lời mời kết bạn của mình',
    });
    expect(findLatestPolicyBlockedRetryTarget(messages, 'FULL')).toEqual({
      messageId: 'a2',
      userPrompt: 'Xem lời mời kết bạn của mình',
    });

    // Returns null if a blocked assistant message is not directly preceded by a user message
    const orphanBlocked = [
      { id: 'u1', role: 'user', content: 'Câu hỏi cũ' },
      { id: 'a1', role: 'assistant', content: 'Trả lời trước', metadata: {} },
      {
        id: 'a2',
        role: 'assistant',
        content: 'Tài khoản đang bật chế độ Riêng tư tối đa...',
        metadata: { policyBlocked: true },
      },
    ];
    expect(findLatestPolicyBlockedRetryTarget(orphanBlocked, 'RESTRICTED')).toBeNull();
  });
});
