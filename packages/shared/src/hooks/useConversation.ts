/**
 * Conversation-related React Query hooks
 *
 * Platform-agnostic hooks for conversations/chat.
 * These hooks use the conversationService and provide type-safe queries and mutations.
 */

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { conversationService } from '../api/services';
import type {
  CursorPageResponse,
  QueryParams,
} from '../types/common.types';
import type {
  ConversationDTO,
  ConversationWithParticipantsDTO,
  CreateConversationInput,
  UpdateConversationInput,
} from '../types/conversation.types';
import type { AttachmentDTO } from '../types/message.types';
import { useUploadOptional } from '../contexts/upload-context';
import { MediaPurpose } from '../types/media.types';
import type { UploadableFile } from '../types/upload.types';
import {
  abandonUploadedMediaBestEffort,
  getMediaUploadErrorMessage,
} from '../utils/media-validation';
import { queryKeys } from './query-keys';

// ==================== Query Hooks ====================

/**
 * Get conversation list with infinite scroll
 */
export const useConversations = (
  params?: QueryParams,
  options?: { enabled?: boolean; staleTime?: number },
) => {
  return useInfiniteQuery<CursorPageResponse<ConversationDTO>>({
    queryKey: [...queryKeys.conversations.list(), params ?? {}] as const,
    queryFn: async ({ pageParam }) => {
      return conversationService.getConversations({
        ...params,
        cursor: pageParam as string | undefined,
      });
    },
    getNextPageParam: (lastPage) => lastPage.hasNextPage ? lastPage.nextCursor ?? undefined : undefined,
    initialPageParam: undefined,
    enabled: options?.enabled ?? true,
    staleTime: options?.staleTime ?? 60_000, // 1 minute
    gcTime: 5 * 60_000, // 5 minutes
  });
};

/**
 * Get a single conversation by ID
 */
export const useConversation = (
  conversationId: string,
  options?: { enabled?: boolean },
) => {
  return useQuery<ConversationWithParticipantsDTO>({
    queryKey: queryKeys.conversations.detail(conversationId),
    queryFn: async () => {
      return conversationService.getConversation(conversationId);
    },
    enabled: options?.enabled !== false && !!conversationId,
    staleTime: 20_000, // 20 seconds
    gcTime: 60_000, // 1 minute
  });
};

// ==================== Mutation Hooks ====================

/**
 * Create a new conversation
 * 
 * @example
 * const createConversation = useCreateConversation();
 * createConversation.mutate({
 *   isGroup: true,
 *   participants: ['user1', 'user2'],
 *   groupName: 'Team Chat',
 *   uploadGroupAvatar: { file: avatarFile, type: MediaType.IMAGE }
 * });
 */
export const useCreateConversation = () => {
  const queryClient = useQueryClient();
  const uploadService = useUploadOptional();

  return useMutation<
    ConversationDTO,
    Error,
    CreateConversationInput & { uploadGroupAvatar?: UploadableFile }
  >({
    mutationFn: async ({ uploadGroupAvatar, ...input }) => {
      let uploadedPublicId: string | undefined;

      // Upload group avatar if provided (for group conversations)
      if (uploadGroupAvatar && input.isGroup) {
        if (!uploadService) {
          throw new Error('Dịch vụ tải tệp chưa sẵn sàng. Vui lòng thử lại sau.');
        }

        try {
          const avatarResult = await uploadService.uploadFile(
            uploadGroupAvatar,
            {
              purpose: MediaPurpose.GROUP_COVER,
              folder: 'conversations/group-avatars',
            },
          );
          uploadedPublicId = avatarResult.publicId;

          const groupAvatar: AttachmentDTO = {
            url: avatarResult.url,
            publicId: avatarResult.publicId,
            mimeType: avatarResult.mimeType || 'image/jpeg',
            fileName: avatarResult.fileName,
            size: avatarResult.size,
          };

          input.groupAvatar = groupAvatar;
        } catch (uploadError) {
          console.error('Group avatar upload failed:', uploadError);
          throw new Error(getMediaUploadErrorMessage(uploadError));
        }
      }

      try {
        return await conversationService.createConversation(input);
      } catch (submitError) {
        await abandonUploadedMediaBestEffort([uploadedPublicId], uploadService);
        throw submitError;
      }
    },
    onSuccess: (newConversation) => {
      // Add to cache
      if (newConversation._id) {
        queryClient.setQueryData<ConversationDTO>(
          queryKeys.conversations.detail(newConversation._id),
          newConversation,
        );
      }

      // Invalidate list
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.list(),
      });
    },
  });
};

/**
 * Update a conversation
 * 
 * @example
 * const updateConversation = useUpdateConversation('conv-123');
 * updateConversation.mutate({
 *   groupName: 'Updated Name',
 *   uploadGroupAvatar: { file: newAvatar, type: MediaType.IMAGE }
 * });
 */
export const useUpdateConversation = (conversationId: string) => {
  const queryClient = useQueryClient();
  const uploadService = useUploadOptional();

  return useMutation<
    ConversationDTO,
    Error,
    UpdateConversationInput & { uploadGroupAvatar?: UploadableFile }
  >({
    mutationFn: async ({ uploadGroupAvatar, ...input }) => {
      let uploadedPublicId: string | undefined;

      // Upload new group avatar if provided
      if (uploadGroupAvatar) {
        if (!uploadService) {
          throw new Error('Dịch vụ tải tệp chưa sẵn sàng. Vui lòng thử lại sau.');
        }

        try {
          const avatarResult = await uploadService.uploadFile(
            uploadGroupAvatar,
            {
              purpose: MediaPurpose.GROUP_COVER,
              folder: `conversations/${conversationId}/avatars`,
            },
          );
          uploadedPublicId = avatarResult.publicId;

          const groupAvatar: AttachmentDTO = {
            url: avatarResult.url,
            publicId: avatarResult.publicId,
            mimeType: avatarResult.mimeType || 'image/jpeg',
            fileName: avatarResult.fileName,
            size: avatarResult.size,
          };

          input.groupAvatar = groupAvatar;
        } catch (uploadError) {
          console.error('Group avatar upload failed:', uploadError);
          throw new Error(getMediaUploadErrorMessage(uploadError));
        }
      }

      try {
        return await conversationService.updateConversation(conversationId, input);
      } catch (submitError) {
        await abandonUploadedMediaBestEffort([uploadedPublicId], uploadService);
        throw submitError;
      }
    },
    onSuccess: (updatedConversation) => {
      // Update cache
      queryClient.setQueryData<ConversationDTO>(
        queryKeys.conversations.detail(conversationId),
        updatedConversation,
      );

      // Invalidate list
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.list(),
      });
    },
  });
};

/**
 * Delete a conversation
 */
export const useDeleteConversation = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: async (conversationId) => {
      return conversationService.deleteConversation(conversationId);
    },
    onSuccess: (_, conversationId) => {
      // Remove from cache
      queryClient.removeQueries({
        queryKey: queryKeys.conversations.detail(conversationId),
      });

      // Invalidate list
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.list(),
      });
    },
  });
};

/**
 * Mark conversation as read
 */
export const useMarkConversationAsRead = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: async (conversationId) => {
      // Note: markAsRead method needs to be implemented in conversationService
      return conversationService.markConversationAsRead(conversationId);
    },
    onSuccess: (_, conversationId) => {
      // Invalidate conversation to update unread count
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.detail(conversationId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.list(),
      });
    },
  });
};

/**
 * Hide conversation
 */
export const useHideConversation = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: async (conversationId) => {
      return conversationService.hideConversation(conversationId);
    },
    onSuccess: (_, conversationId) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.detail(conversationId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.list(),
      });
    },
  });
};

/**
 * Unhide conversation
 */
export const useUnhideConversation = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: async (conversationId) => {
      return conversationService.unhideConversation(conversationId);
    },
    onSuccess: (_, conversationId) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.detail(conversationId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.list(),
      });
    },
  });
};

/**
 * Leave conversation
 */
export const useLeaveConversation = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: async (conversationId) => {
      return conversationService.leaveConversation(conversationId);
    },
    onSuccess: (_, conversationId) => {
      queryClient.removeQueries({
        queryKey: queryKeys.conversations.detail(conversationId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.list(),
      });
    },
  });
};
