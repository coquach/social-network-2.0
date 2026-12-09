/**
 * React Query Hooks for @repo/shared
 *
 * Platform-agnostic hooks that work with React Query.
 * These hooks use the services layer and provide caching, optimistic updates,
 * and automatic refetching.
 */

// Query keys
export * from './query-keys';

// Post hooks
export * from './usePost';

// User hooks
export * from './useUser';

// Comment hooks
export * from './useComment';

// Reaction hooks
export * from './useReaction';

// Share hooks
export * from './useShare';

// Notification hooks
export * from './useNotification';

// Device token hooks
export * from './useDeviceToken';

// Message hooks
export * from './useMessage';

// Emotion hooks
export * from './useEmotion';

// User activity hooks
export * from './useUserActivity';

// Moderation hooks
export * from './useModeration';

// Conversation hooks
export * from './useConversation';

// Friend hooks
export * from './useFriend';

// Feed hooks
export * from './useFeed';

// Group hooks
export * from './useGroup';

// Search hooks
export * from './useSearch';

// Report hooks
export * from './useReport';

// Chatbot hooks
export * from './useChatbot';
export * from './useMusic';

// Group permission hooks
export * from './use-group-permissions';

// Call hooks
export * from './useCall';
export * from './useMedia';

// UI utility hooks (web-only, requires DOM)
// Note: Import these directly from './useUI' in web apps only
// export * from './useUI';

export * from './useActiveChannel';

export * from './use-policy-session';
