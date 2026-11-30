import { friendService } from '../api/services/friend.service';
import { groupService } from '../api/services/group.service';
import { queryKeys } from '../hooks/query-keys';
import type {
  AssistantCardInlineAction,
  AssistantCardInteractionMode,
  AssistantNavigateAction,
  AssistantProposeAction,
  AssistantShowCardAction,
} from '../types/chatbot.types';

export const isNavigateAction = (value: unknown): value is AssistantNavigateAction => {
  if (!value || typeof value !== 'object') return false;
  const action = value as Partial<AssistantNavigateAction>;
  return (
    action.type === 'navigate' &&
    typeof action.id === 'string' &&
    typeof action.label === 'string' &&
    typeof action.payload?.destinationId === 'string'
  );
};

export const isShowCardAction = (value: unknown): value is AssistantShowCardAction => {
  if (!value || typeof value !== 'object') return false;
  const action = value as Partial<AssistantShowCardAction>;
  return (
    action.type === 'show_card' &&
    typeof action.id === 'string' &&
    typeof action.payload === 'object' &&
    action.payload !== null &&
    typeof (action.payload as { cardType?: unknown }).cardType === 'string' &&
    typeof (action.payload as { title?: unknown }).title === 'string'
  );
};

export const isProposeAction = (value: unknown): value is AssistantProposeAction => {
  if (!value || typeof value !== 'object') return false;
  const action = value as Partial<AssistantProposeAction>;
  const payload = action.payload as Record<string, unknown> | null | undefined;
  return (
    action.type === 'propose_action' &&
    typeof action.id === 'string' &&
    typeof payload === 'object' &&
    payload !== null &&
    typeof payload.actionName === 'string' &&
    typeof payload.idempotencyKey === 'string' &&
    (payload.proposalToken == null || typeof payload.proposalToken === 'string') &&
    (payload.conversationId == null || typeof payload.conversationId === 'string')
  );
};

/**
 * Reads navigation actions from a chat message's `metadata`.
 * Metadata crosses a network/storage boundary, so it is validated rather than cast.
 */
export const getAssistantMessageActions = (
  metadata: unknown,
): AssistantNavigateAction[] => {
  const meta = metadata as
    | { actions?: unknown; suggestedActions?: unknown }
    | null
    | undefined;
  const raw = meta?.actions ?? meta?.suggestedActions;
  return Array.isArray(raw) ? raw.filter(isNavigateAction) : [];
};

/**
 * Reads mini cards from a chat message's `metadata`.
 * Supports both dedicated `cards` field and fallback `actions` list.
 */
export const getAssistantMessageCards = (
  metadata: unknown,
): AssistantShowCardAction[] => {
  if (!metadata || typeof metadata !== 'object') return [];
  const meta = metadata as {
    cards?: unknown;
    actions?: unknown;
    suggestedActions?: unknown;
  };
  if (Array.isArray(meta.cards)) {
    const fromCards = meta.cards.filter(isShowCardAction);
    if (fromCards.length > 0) return fromCards;
  }
  const rawActions = meta.actions ?? meta.suggestedActions;
  if (Array.isArray(rawActions)) {
    return rawActions.filter(isShowCardAction);
  }
  return [];
};

/**
 * Reads action proposals (write confirmation cards) from a chat message's `metadata`.
 */
export const getAssistantProposeActions = (
  metadata: unknown,
): AssistantProposeAction[] => {
  if (!metadata || typeof metadata !== 'object') return [];
  const meta = metadata as {
    proposals?: unknown;
    actions?: unknown;
    suggestedActions?: unknown;
  };
  if (Array.isArray(meta.proposals)) {
    const fromProposals = meta.proposals.filter(isProposeAction);
    if (fromProposals.length > 0) return fromProposals;
  }
  const rawActions = meta.actions ?? meta.suggestedActions;
  if (Array.isArray(rawActions)) {
    return rawActions.filter(isProposeAction);
  }
  return [];
};

export interface ProposalExecutionContext {
  proposalToken: string | undefined;
  conversationId: string | undefined;
  isExpired: boolean;
  isMissingToken: boolean;
  canExecute: boolean;
}

/**
 * Resolves the execution token and conversation binding for a proposed action.
 * Legacy persisted proposals without a token or expired proposals cannot be executed.
 */
export const resolveProposalExecutionContext = (
  proposal: AssistantProposeAction,
  fallbackConversationId?: string,
): ProposalExecutionContext => {
  const proposalToken = proposal.payload.proposalToken?.trim() || undefined;
  const rawConversationId =
    proposal.payload.conversationId?.trim() || fallbackConversationId?.trim() || undefined;
  const conversationId = rawConversationId && rawConversationId !== 'new' ? rawConversationId : undefined;

  const expiresAtMs = proposal.payload.expiresAt ? Date.parse(proposal.payload.expiresAt) : Number.NaN;
  const isExpired = Number.isFinite(expiresAtMs) && expiresAtMs <= Date.now();
  const isMissingToken = !proposalToken;

  return {
    proposalToken,
    conversationId,
    isExpired,
    isMissingToken,
    canExecute: Boolean(proposalToken && conversationId && !isExpired),
  };
};

/**
 * Returns true when an action execution error indicates a permanent token,
 * expiry, or conversation-binding rejection that retrying cannot resolve.
 */
export const isNonRetryableProposalError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;
  const err = error as { status?: unknown; response?: { status?: unknown } };
  const status = typeof err.status === 'number' ? err.status : err.response?.status;
  return status === 400 || status === 401 || status === 403 || status === 410;
};

export type PolicyBlockBannerState = 'user_restricted' | 'server_degraded' | null;

/**
 * Determines which policy-blocked banner (if any) to render for an assistant message.
 * Decouples server fail-closed RESTRICTED states from the user's cached aiPolicy setting.
 */
export const getPolicyBlockBannerState = (
  content: string,
  metadata: unknown,
  userAiPolicy?: string,
): PolicyBlockBannerState => {
  const isUserRestricted = userAiPolicy === 'RESTRICTED';
  const meta =
    metadata && typeof metadata === 'object'
      ? (metadata as { policyBlocked?: unknown; model?: unknown })
      : null;
  const metaBlocked = meta?.policyBlocked === true;
  const normalized = (content ?? '').toLowerCase();
  const isUserPolicyGuardMessage =
    meta?.model === 'policy-guard' || normalized.includes('riêng tư tối đa');

  if (metaBlocked) {
    if (isUserRestricted) {
      return 'user_restricted';
    }
    // Historical user-restricted messages should not turn into false server-degraded
    // warnings after the user enables FULL access.
    return isUserPolicyGuardMessage ? null : 'server_degraded';
  }

  if (isUserRestricted) {
    if (
      normalized.includes('riêng tư tối đa') ||
      normalized.includes('quyền riêng tư') ||
      normalized.includes('không thể truy cập') ||
      normalized.includes('không thể thực hiện thao tác')
    ) {
      return 'user_restricted';
    }
  }

  return null;
};

const SUPPORTED_INLINE_CARD_ACTIONS: ReadonlySet<AssistantCardInlineAction> =
  new Set<AssistantCardInlineAction>([
    'send_friend_request',
    'accept_friend_request',
    'join_group',
  ]);

const INLINE_ACTION_LABELS: Record<
  AssistantCardInlineAction,
  { ctaLabel: string; doneLabel: string; successMessage: string }
> = {
  send_friend_request: {
    ctaLabel: 'Kết bạn',
    doneLabel: 'Đã gửi lời mời',
    successMessage: 'Đã gửi lời mời kết bạn!',
  },
  accept_friend_request: {
    ctaLabel: 'Chấp nhận',
    doneLabel: 'Đã kết bạn',
    successMessage: 'Đã chấp nhận lời mời kết bạn!',
  },
  join_group: {
    ctaLabel: 'Tham gia',
    doneLabel: 'Đã gửi yêu cầu',
    successMessage: 'Đã gửi yêu cầu tham gia nhóm!',
  },
};

export interface ResolvedCardInteraction {
  interactionMode: AssistantCardInteractionMode;
  inlineAction: AssistantCardInlineAction | null;
  entityId: string | null;
  ctaLabel: string | null;
  doneLabel: string | null;
}

/**
 * Resolves whether a ShowCardAction supports an inline Tier A CTA or is view-only.
 */
export const resolveCardInteraction = (
  card: AssistantShowCardAction,
): ResolvedCardInteraction => {
  const meta = card.payload.metadata;
  const rawEntityId = meta?.entityId ?? meta?.userId ?? meta?.groupId;
  const entityId =
    typeof rawEntityId === 'string' && rawEntityId.trim().length > 0
      ? rawEntityId.trim()
      : null;

  const rawInlineAction = meta?.inlineAction;
  const isSupportedInlineAction =
    typeof rawInlineAction === 'string' &&
    SUPPORTED_INLINE_CARD_ACTIONS.has(rawInlineAction as AssistantCardInlineAction);

  if (
    meta?.interactionMode === 'inline_tier_a' &&
    isSupportedInlineAction &&
    entityId
  ) {
    const inlineAction = rawInlineAction as AssistantCardInlineAction;
    const labels = INLINE_ACTION_LABELS[inlineAction];
    return {
      interactionMode: 'inline_tier_a',
      inlineAction,
      entityId,
      ctaLabel: labels.ctaLabel,
      doneLabel: labels.doneLabel,
    };
  }

  return {
    interactionMode: 'view_only',
    inlineAction: null,
    entityId,
    ctaLabel: null,
    doneLabel: null,
  };
};

const getHttpStatusFromError = (error: unknown): number | undefined => {
  if (!error || typeof error !== 'object') return undefined;
  const err = error as { status?: unknown; response?: { status?: unknown } };
  if (typeof err.status === 'number') return err.status;
  if (typeof err.response?.status === 'number') return err.response.status;
  return undefined;
};

const getErrorMessageText = (error: unknown): string => {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  if (typeof error === 'object') {
    const err = error as {
      message?: unknown;
      response?: { data?: { message?: unknown } };
    };
    if (typeof err.response?.data?.message === 'string') {
      return err.response.data.message;
    }
    if (typeof err.message === 'string') {
      return err.message;
    }
  }
  return '';
};

const ALREADY_COMPLETED_ERROR_PATTERNS = [
  'already',
  'đã gửi',
  'đã kết bạn',
  'đã là bạn',
  'đã tham gia',
  'đã là thành viên',
  'tồn tại',
];

/**
 * Identifies idempotent conflict errors indicating the inline Tier A action
 * was already completed previously (e.g. from a reloaded chat history card).
 */
export const isAlreadyCompletedInlineActionError = (error: unknown): boolean => {
  if (getHttpStatusFromError(error) === 409) {
    return true;
  }
  const msg = getErrorMessageText(error).toLowerCase();
  if (!msg) return false;
  return ALREADY_COMPLETED_ERROR_PATTERNS.some((pattern) => msg.includes(pattern));
};

export interface InlineCardActionDeps {
  sendFriendRequest: (targetId: string) => Promise<unknown>;
  acceptFriendRequest: (requesterId: string) => Promise<unknown>;
  requestToJoinGroup: (groupId: string) => Promise<unknown>;
  acceptGroupInvite: (groupId: string) => Promise<unknown>;
}

export interface ExecuteInlineCardActionResult {
  status: 'success' | 'already_done';
  message: string;
}

const defaultInlineCardActionDeps: InlineCardActionDeps = {
  sendFriendRequest: (targetId) => friendService.sendFriendRequest(targetId),
  acceptFriendRequest: (requesterId) => friendService.acceptFriendRequest(requesterId),
  requestToJoinGroup: (groupId) => groupService.requestToJoinGroup(groupId),
  acceptGroupInvite: (groupId) => groupService.acceptGroupInvite(groupId),
};

/**
 * Executes an inline Tier A Mini Card action directly via native gateway services.
 * For `join_group`, tries `requestToJoinGroup` first and falls back to `acceptGroupInvite`
 * on 400/409 responses so invited-group cards work seamlessly.
 */
export const executeInlineCardAction = async (
  inlineAction: AssistantCardInlineAction,
  entityId: string,
  deps: InlineCardActionDeps = defaultInlineCardActionDeps,
): Promise<ExecuteInlineCardActionResult> => {
  const labels = INLINE_ACTION_LABELS[inlineAction];

  if (inlineAction === 'join_group') {
    try {
      await deps.requestToJoinGroup(entityId);
      return { status: 'success', message: labels.successMessage };
    } catch (primaryErr) {
      const status = getHttpStatusFromError(primaryErr);
      if (status === 400 || status === 409) {
        try {
          await deps.acceptGroupInvite(entityId);
          return { status: 'success', message: 'Đã tham gia nhóm!' };
        } catch (fallbackErr) {
          if (
            isAlreadyCompletedInlineActionError(fallbackErr) ||
            isAlreadyCompletedInlineActionError(primaryErr)
          ) {
            return { status: 'already_done', message: 'Đã thực hiện' };
          }
          throw fallbackErr;
        }
      }
      if (isAlreadyCompletedInlineActionError(primaryErr)) {
        return { status: 'already_done', message: 'Đã thực hiện' };
      }
      throw primaryErr;
    }
  }

  try {
    if (inlineAction === 'send_friend_request') {
      await deps.sendFriendRequest(entityId);
    } else if (inlineAction === 'accept_friend_request') {
      await deps.acceptFriendRequest(entityId);
    }
    return { status: 'success', message: labels.successMessage };
  } catch (err) {
    if (isAlreadyCompletedInlineActionError(err)) {
      return { status: 'already_done', message: 'Đã thực hiện' };
    }
    throw err;
  }
};

/**
 * Returns React Query keys that should be invalidated after an assistant action succeeds.
 */
export const getQueryKeysToInvalidateForAssistantAction = (
  actionName: string,
): ReadonlyArray<readonly unknown[]> => {
  switch (actionName) {
    case 'mark_all_notifications_read':
      return [queryKeys.notifications.all, queryKeys.notifications.unreadCount()];
    case 'send_friend_request':
      return [
        queryKeys.friends.all,
        queryKeys.friends.suggestions(),
        queryKeys.friends.requests(),
      ];
    case 'accept_friend_request':
      return [
        queryKeys.friends.all,
        queryKeys.friends.list(),
        queryKeys.friends.requests(),
      ];
    case 'join_group':
      return [
        queryKeys.groups.all,
        queryKeys.groups.myGroups(),
        queryKeys.groups.recommended(),
        queryKeys.groups.invited(),
      ];
    default:
      return [];
  }
};

/**
 * Deduplicates navigation buttons when the inline `user_restricted` privacy banner
 * is already displayed on the same message, keeping manual data-screen buttons.
 */
export const filterAssistantNavigateActions = (
  actions: AssistantNavigateAction[],
  bannerState: PolicyBlockBannerState,
  hidePrivacyAction = false,
): AssistantNavigateAction[] => {
  if (bannerState !== 'user_restricted' && !hidePrivacyAction) {
    return actions;
  }
  return actions.filter(
    (action) => action.payload.destinationId !== 'settings.privacy',
  );
};

export interface PolicyBlockedRetryTarget {
  messageId: string;
  userPrompt: string;
}

/**
 * Finds the most recent policy-blocked assistant message and the user prompt
 * immediately preceding it, so the UI can offer a one-tap retry after granting FULL policy.
 */
export const findLatestPolicyBlockedRetryTarget = (
  messages: ReadonlyArray<{
    id: string;
    role: string;
    content: string;
    metadata?: unknown;
  }>,
  userAiPolicy?: string,
): PolicyBlockedRetryTarget | null => {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg.role !== 'assistant') continue;

    const metaBlocked = Boolean(
      msg.metadata &&
        typeof msg.metadata === 'object' &&
        (msg.metadata as { policyBlocked?: unknown }).policyBlocked === true,
    );
    const bannerState = getPolicyBlockBannerState(
      msg.content,
      msg.metadata,
      userAiPolicy,
    );
    if (!metaBlocked && bannerState !== 'user_restricted') {
      continue;
    }

    for (let j = i - 1; j >= 0; j -= 1) {
      const prev = messages[j];
      if (prev.role === 'user' && prev.content.trim().length > 0) {
        return {
          messageId: msg.id,
          userPrompt: prev.content.trim(),
        };
      }
      if (prev.role === 'assistant') {
        break;
      }
    }
    return null;
  }

  return null;
};
