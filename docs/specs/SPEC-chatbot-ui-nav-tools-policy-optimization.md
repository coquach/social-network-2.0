# Spec: Chatbot UI Enhancements for Nav, Tools & Policy Optimization

## Problem Statement

Backend branch `feat/chatbot-nav-tools-policy-optimization` introduced major architectural changes to Sentimeta's AI assistant:
1. Entity-targeted write actions (`send_friend_request`, `accept_friend_request`, `join_group`) were removed from `ActionConfirmationCard` and moved onto enriched Interactive Mini Cards (`ShowCardAction.payload.metadata`), while destructive Tier B actions (`block_user`, `unfriend_user`, `leave_group`, `decline_friend_request`, `cancel_friend_request`) were restricted to `view_only` navigation.
2. Only zero-ambiguity global actions (`mark_all_notifications_read`, under category `account`) remain allowlisted for `ActionConfirmationCard`.
3. Under `RESTRICTED` privacy policy, personal data queries and write-action requests short-circuit with `policyBlocked: true` and `suggestedActions` containing both `Cài đặt Quyền riêng tư` (`settings.privacy`) and the target data screen.
4. Under `FULL` privacy policy, data-view queries (`xem lời mời kết bạn`, `xem nhóm của tôi`, etc.) now return both Interactive Mini Cards and a ride-along `howto` navigation button.

On the frontend (`apps/web`, `apps/native`, and `@repo/shared`), users currently experience four friction points:
- Mini Cards ignore `interactionMode` and `inlineAction`, forcing users to leave chat just to accept a friend request, send a friend request, or join a recommended/invited group.
- Executing `mark_all_notifications_read` from `ActionConfirmationCard` does not refresh cached notification badges/lists, and `account` category is not explicitly mapped.
- When `RESTRICTED` policy blocks a query, the UI renders both the `Cài đặt Quyền riêng tư` navigation button and the inline `PolicyBlockBanner` toggle simultaneously, creating duplicate CTAs, and after enabling `FULL`, users have to retype their question manually.
- When Mini Cards and `howto` navigation buttons appear in the same message, the navigation pill competes visually with the primary cards instead of acting as a compact secondary link.

## Solution

Synchronize `@repo/shared`, Web (`apps/web`), and Native (`apps/native`) around the new backend contract:
- Upgrade Mini Cards to support one-tap inline Tier A actions (`Kết bạn`, `Chấp nhận`, `Tham gia`) directly inside the chat bubble via native gateway APIs, keeping the card body clickable to view the detail page and leaving `view_only` cards as view-only navigation.
- Align `ActionConfirmationCard` with global-only actions (`category: "account"`, backward-compatible rendering for historical proposals) and automatically invalidate notification React Query caches on successful execution.
- Deduplicate `RESTRICTED` policy-blocked UI by hiding the redundant `settings.privacy` button when the inline `user_restricted` banner is visible, while keeping manual data-screen navigation buttons and adding an explicit **"Thử lại câu hỏi vừa rồi"** button on the latest blocked turn once `FULL` is enabled.
- Demote ride-along `howto` navigation buttons to a subtle footer link style whenever the same assistant message also displays Mini Cards.

## User Stories

1. As a Sentimeta user on Web, I want to tap a single inline **"Kết bạn"** button on a user Mini Card returned by the assistant, so that I can send a friend request without leaving the chat sheet.
2. As a Sentimeta user on Native, I want to tap a single inline **"Kết bạn"** button on a user Mini Card returned by the assistant, so that I can send a friend request without leaving the assistant modal.
3. As a Sentimeta user on Web or Native, I want to tap **"Chấp nhận"** directly on a friend-request Mini Card, so that I can accept incoming friend requests in one tap.
4. As a Sentimeta user on Web or Native, I want to tap **"Tham gia"** directly on a group Mini Card (whether from group recommendations or group invitations), so that I can join or accept the invitation seamlessly without caring which backend endpoint is used.
5. As a Sentimeta user, I want the card body (avatar, title, subtitle) of an interactive Mini Card to remain clickable to open the full profile or group page, so that I can inspect more details before or after taking action.
6. As a Sentimeta user, I want Mini Cards marked `view_only` (such as when I ask to block, unfriend, or leave a group) to only show a navigation button ("Xem"), so that destructive actions are never executed accidentally inside chat.
7. As a Sentimeta user, I want immediate inline visual feedback (`Đang xử lý...` → completed state) on the Mini Card when I tap an inline CTA, so that I know my action succeeded without closing the chat.
8. As a Sentimeta user, I want my friends list, friend requests, and groups views to reflect inline Mini Card actions automatically via cache invalidation, so that I do not see stale data when I navigate to those screens.
9. As a Sentimeta user reloading an older chat conversation, I want clicking an already-completed inline Mini Card CTA to gracefully display a completed state when the server reports a conflict (already sent / already friends / already a member), rather than showing a scary red error.
10. As a Sentimeta user, I want clicking an inline Mini Card CTA that fails due to a transient network/server error to display a concise error message with a retry option, so that I can recover easily.
11. As a Sentimeta user on Web or Native, I want `ActionConfirmationCard` to render global account actions (`mark_all_notifications_read`, `category: "account"`) with an appropriate icon and styling, while still rendering legacy proposals in my chat history safely without crashing.
12. As a Sentimeta user, I want my notification badge and notification list to update immediately after confirming `mark_all_notifications_read` in chat, so that unread indicators disappear right away.
13. As a Sentimeta user in `RESTRICTED` privacy mode, I want the redundant `Cài đặt Quyền riêng tư` navigation button hidden when the inline privacy consent banner is already shown on the same message, so that the message bubble is clean and uncluttered.
14. As a Sentimeta user in `RESTRICTED` privacy mode, I want the manual destination button (e.g., `Bạn bè`, `Thông báo`, `Nhóm của tôi`) to remain visible alongside the privacy banner, so that I can choose to view my data manually without enabling `FULL` AI access.
15. As a Sentimeta user who just switched from `RESTRICTED` to `FULL` via the inline privacy banner, I want a **"Thử lại câu hỏi vừa rồi"** button on the most recent blocked message, so that I can consciously re-send my previous question in one tap without retyping it.
16. As a Sentimeta user in `FULL` mode asking to view entities (e.g., *"xem lời mời kết bạn"*, *"xem nhóm của tôi"*), I want the ride-along navigation button below the Mini Cards to appear as a compact secondary footer link, so that the Mini Cards remain the visual focal point.

## Implementation Decisions

- **Shared Domain Layer (`@repo/shared`)**:
  - Extend chatbot types with `AssistantCardInteractionMode` (`'inline_tier_a' | 'view_only'`), `AssistantCardInlineAction` (`'send_friend_request' | 'accept_friend_request' | 'join_group'`), typed `AssistantCardMetadata`, and `'account'` in `AssistantActionCategory`.
  - Add pure helper `resolveCardInteraction` to parse `ShowCardAction.payload.metadata` (`interactionMode`, `inlineAction`, `entityId` with fallback to `userId`/`groupId`) and return standardized Vietnamese CTA/done labels.
  - Add `executeInlineCardAction` orchestrator in `@repo/shared` that dispatches:
    - `send_friend_request` → `friendService.sendFriendRequest(entityId)`
    - `accept_friend_request` → `friendService.acceptFriendRequest(entityId)`
    - `join_group` → `groupService.requestToJoinGroup(entityId)`, falling back to `groupService.acceptGroupInvite(entityId)` on HTTP 400/409 errors.
    - Maps HTTP 409 / already-exists messages into a non-throwing `{ status: 'already_done', message }` result.
  - Add `getQueryKeysToInvalidateForAssistantAction` returning the exact React Query keys to invalidate for `mark_all_notifications_read`, `send_friend_request`, `accept_friend_request`, and `join_group`.
  - Add `filterAssistantNavigateActions` to remove `settings.privacy` when `PolicyBlockBannerState === 'user_restricted'`.
  - Add `findLatestPolicyBlockedRetryTarget` to locate the latest policy-blocked assistant message ID and its immediately preceding user message content.
- **Web & Native Mini Cards (`AssistantCards`)**:
  - Keep chat open on inline Tier A execution; keep state in-session (local React state keyed by card ID) to avoid N+1 status fetches on history load.
  - Separate touch/click targets for `inline_tier_a` cards: clicking the card body navigates to `actionUrl`; clicking the right-side CTA executes the inline action directly without closing the chat.
  - For `view_only` cards, retain the existing navigation CTA on the right.
  - Invalidate returned React Query keys via `useQueryClient()` after inline action completion; show toast feedback on Web.
- **Web & Native Action Confirmation (`ActionConfirmationCard`)**:
  - Map `category === 'account'` icon cleanly while preserving legacy icon cases for historical messages.
  - Wire `onExecuted` in both Web (`AssistantSheet`) and Native (`AssistantChatModal`) to invalidate React Query keys returned by `getQueryKeysToInvalidateForAssistantAction(result.actionName)`.
- **Web & Native Policy Banner & Retry**:
  - Track when the user grants `FULL` policy inline from a blocked message banner; render a **"Thử lại câu hỏi vừa rồi"** button on the latest blocked message that calls `sendMessage(retryPrompt)` when tapped.
  - Filter `AssistantActionButtons` via `filterAssistantNavigateActions(actions, bannerState)` before rendering.
- **Web & Native Navigation Button Visual Hierarchy (`AssistantActionButtons`)**:
  - Add a `variant?: 'default' | 'secondary'` prop; pass `variant={cards.length > 0 ? 'secondary' : 'default'}` so ride-along `howto` buttons render as a subtle compact footer link beneath Mini Cards.

## Testing Decisions

- **What makes a good test**: Test external behavior and contracts at the shared domain boundary (inputs → outputs, gateway dispatch calls, fallback behavior, error classification, action filtering, retry target resolution, and cache invalidation key selection) without asserting internal implementation details.
- **Primary testing seam**: Vitest unit/orchestration tests in `@repo/shared` (extending the existing chatbot hardening test suite), injecting mock gateway service functions at the boundary of `executeInlineCardAction`.
- **Verification seam for UI layers**: Monorepo `typecheck` and `lint` across `packages/shared`, `apps/web`, and `apps/native` (as Web and Native currently do not have component test runners configured).

## Out of Scope

- Adding or modifying quick-reply / starter prompt chips (explicitly excluded).
- Modifying backend services in `SE121-microservices` (e.g., splitting `accept_group_invite` on backend or exposing `TurnMode` in response DTOs).
- Persisting inline Mini Card click states to backend chat history or querying per-card relationship/membership status on history reload.

## Further Notes

- If the backend later introduces a dedicated `accept_group_invite` value for `inlineAction`, `resolveCardInteraction` and `executeInlineCardAction` can support it cleanly alongside the existing `join_group` fallback.
