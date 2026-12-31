/**
 * User-related React Query hooks
 *
 * Platform-agnostic hooks for user profiles with optimistic updates.
 * These hooks use the userService and provide type-safe queries and mutations.
 */

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { friendService } from '../api/services/friend.service';
import { userService } from '../api/services/user.service';
import type { CursorPageResponse, QueryParams } from '../types/common.types';
import type {
  UpdateUserInput,
  UserDTO,
  UserProfile,
} from '../types/user.types';
import type { UserSnapshotDTO } from '../types';
import { useAuth } from '../contexts/auth-context';
import { useUploadOptional } from '../contexts/upload-context';
import { MediaPurpose } from '../types/media.types';
import type { UploadableFile } from '../types/upload.types';
import {
  abandonUploadedMediaBestEffort,
  getMediaUploadErrorMessage,
} from '../utils/media-validation';
import {
  cancelQueries,
  invalidateQueries,
  restoreQueryData,
  snapshotQueryData,
} from '../utils/cache-utils';
import { queryConfigs } from '../utils/query-configs';
import { queryKeys } from './query-keys';
import { applyPrivacyPolicy } from '../utils/privacy';

// ==================== Query Hooks ====================

/**
 * Get current authenticated user
 */
export const useCurrentUser = (options?: { enabled?: boolean }) => {
  const { userId } = useAuth();

  return useQuery<UserProfile>({
    queryKey: queryKeys.user.current(),
    queryFn: async () => {
      if (!userId) {
        throw new Error('Current user is not available');
      }

      return userService.getUser(userId);
    },
    enabled: !!userId && (options?.enabled ?? true),
    ...queryConfigs.semiStatic, // User profile changes infrequently
  });
};

/**
 * Lightweight user summary hook (name, avatar) without fetching relationship status.
 * Uses a separate query key so it does not overwrite full profile data in cache.
 */
export const useUserSummary = (
  userId: string,
  options?: { enabled?: boolean },
) => {
  return useQuery<UserSnapshotDTO | null>({
    queryKey: queryKeys.user.summary(userId),
    queryFn: async () => {
      const profile = await userService.getUser(userId);
      if (!profile) return null;

      return {
        id: profile.id,
        firstName: profile.firstName,
        lastName: profile.lastName,
        avatarUrl: profile.avatarUrl,
      };
    },
    enabled: options?.enabled !== false && !!userId,
    ...queryConfigs.semiStatic,
  });
};

/**
 * Get user profile by ID
 */
export const useUser = (userId: string, options?: { enabled?: boolean }) => {
  return useQuery<UserProfile>({
    queryKey: queryKeys.user.detail(userId),
    queryFn: async () => {
      const [profile, relation] = await Promise.all([
        userService.getUser(userId),
        friendService.getRelationshipStatus(userId).catch(() => ({ status: 'NONE' as const })),
      ]);

      const finalRelation = profile.relation?.status === 'SELF' ? profile.relation : relation;
      const sanitizedProfile = applyPrivacyPolicy(profile, finalRelation.status);

      return {
        ...sanitizedProfile,
        relation: finalRelation,
      } as UserProfile;
    },
    enabled: options?.enabled !== false && !!userId,
    ...queryConfigs.semiStatic,
  });
};

// /**
//  * Search users
//  */
// export const useSearchUsers = (query: string, params?: QueryParams) => {
//   return useInfiniteQuery<CursorPageResponse<UserDTO>>({
//     queryKey: [...queryKeys.search.users(query), params ?? {}] as const,
//     queryFn: async ({ pageParam }) => {
//       return userService.searchUsers({
//         query,
//         cursor: pageParam as string | undefined,
//         limit: params?.limit,
//       });
//     },
//     getNextPageParam: (lastPage) =>
//       lastPage.hasNextPage ? (lastPage.nextCursor ?? undefined) : undefined,
//     initialPageParam: undefined,
//     enabled: query.length > 0,
//     ...queryConfigs.standard,
//   });
// };

/**
 * Get user's friends list
 */
export const useUserFriends = (userId: string, params?: QueryParams) => {
  return useInfiniteQuery<CursorPageResponse<UserDTO>>({
    queryKey: [...queryKeys.user.friends(userId), params ?? {}] as const,
    queryFn: async ({ pageParam }) => {
      const friendIdsPage = await friendService.getFriends(userId, {
        ...params,
        cursor: pageParam as string | undefined,
      });

      const users: (UserDTO | null)[] = [];
      for (const friendId of (friendIdsPage.data ?? [])) {
        try {
          const user = await userService.getUser(friendId);
          users.push(user);
        } catch {
          users.push(null);
        }
      }

      return {
        ...friendIdsPage,
        data: users.filter((item): item is UserDTO => item !== null),
      };
    },
    getNextPageParam: (lastPage) =>
      lastPage.hasNextPage ? (lastPage.nextCursor ?? undefined) : undefined,
    initialPageParam: undefined,
    enabled: !!userId,
    ...queryConfigs.semiStatic,
  });
};

// ==================== Mutation Hooks ====================

/**
 * Update user profile
 * With optimistic updates
 *
 * @example
 * const updateProfile = useUpdateProfile();
 * updateProfile.mutate({
 *   firstName: 'John',
 *   bio: 'Software engineer',
 *   uploadAvatar: { file: avatarFile, type: MediaType.IMAGE },
 *   uploadCover: { file: coverFile, type: MediaType.IMAGE }
 * });
 */
export const useUpdateProfile = () => {
  const queryClient = useQueryClient();
  const uploadService = useUploadOptional();

  return useMutation<
    UserDTO,
    Error,
    UpdateUserInput & {
      uploadAvatar?: UploadableFile;
      uploadCover?: UploadableFile;
    }
  >({
    mutationFn: async ({ uploadAvatar, uploadCover, ...input }) => {
      let coverPublicId: string | undefined;
      const payload: UpdateUserInput = { ...input };

      // Upload cover image via unified signed media architecture (USER_COVER)
      if (uploadCover) {
        if (!uploadService) {
          throw new Error('Dịch vụ tải tệp chưa sẵn sàng. Vui lòng thử lại sau.');
        }

        try {
          const coverResult = await uploadService.uploadFile(uploadCover, {
            purpose: MediaPurpose.USER_COVER,
            folder: 'users/covers',
          });
          coverPublicId = coverResult.publicId;
          payload.coverImage = {
            url: coverResult.url,
            publicId: coverResult.publicId,
          };
          delete payload.coverImageUrl;
        } catch (uploadError) {
          console.error('Cover image upload failed:', uploadError);
          throw new Error(getMediaUploadErrorMessage(uploadError));
        }
      }

      try {
        // User avatar continues to sync through Clerk via PATCH /users multipart `avatarUrl`
        if (uploadAvatar) {
          const formData = new FormData();
          formData.append('avatarUrl', uploadAvatar.file as any);

          const stringFields = [
            'firstName',
            'lastName',
            'bio',
            'location',
            'jobTitle',
            'company',
            'school',
          ] as const;

          for (const key of stringFields) {
            const value = payload[key];
            if (value !== undefined) {
              formData.append(key, value);
            }
          }

          if (payload.isActive !== undefined) {
            formData.append('isActive', String(payload.isActive));
          }

          if (payload.interests !== undefined) {
            if (payload.interests.length === 0) {
              formData.append('interests', '[]');
            } else {
              payload.interests.forEach((interest, idx) => {
                formData.append(`interests[${idx}]`, interest);
              });
            }
          }

          if (payload.privacySettings) {
            for (const [key, val] of Object.entries(payload.privacySettings)) {
              if (val !== undefined) {
                formData.append(`privacySettings[${key}]`, String(val));
              }
            }
          }

          if (payload.coverImage?.url) {
            formData.append('coverImage[url]', payload.coverImage.url);
          }
          if (payload.coverImage?.publicId) {
            formData.append('coverImage[publicId]', payload.coverImage.publicId);
          }

          return await userService.updateProfile(formData);
        }

        return await userService.updateProfile(payload);
      } catch (submitError) {
        await abandonUploadedMediaBestEffort([coverPublicId], uploadService);
        throw submitError;
      }
    },
    onMutate: async (updatedProfile) => {
      // Cancel outgoing queries
      await cancelQueries(queryClient, [
        [...queryKeys.user.current()] as unknown[],
      ]);

      // Snapshot for rollback
      const context = snapshotQueryData<UserDTO>(queryClient, [
        ...queryKeys.user.current(),
      ] as unknown[]);

      // Strip upload descriptors so raw File objects never pollute UserDTO cache
      const {
        uploadAvatar: _uploadAvatar,
        uploadCover: _uploadCover,
        privacySettings,
        ...optimisticFields
      } = updatedProfile;

      // Optimistically update current user
      queryClient.setQueryData<UserDTO>(queryKeys.user.current(), (old) =>
        old && {
          ...old,
          ...optimisticFields,
          ...(privacySettings && {
            privacySettings: { ...old.privacySettings, ...privacySettings },
          }),
        },
      );

      return context;
    },
    onSuccess: (updatedUser) => {
      // Update current user cache
      queryClient.setQueryData<UserDTO>(queryKeys.user.current(), updatedUser);

      // Update user detail cache
      queryClient.setQueryData<UserProfile>(
        queryKeys.user.detail(updatedUser.id),
        updatedUser,
      );

      // Invalidate all user queries to refresh everywhere
      invalidateQueries(queryClient, [[...queryKeys.user.all] as unknown[]]);
    },
    onError: (_error, _variables, context) => {
      // Rollback on error
      if (context) {
        restoreQueryData(
          queryClient,
          [...queryKeys.user.current()] as unknown[],
          context,
        );
      }
    },
  });
};

// ==================== Friend Hooks ====================

/**
 * Send friend request
 */
export const useSendFriendRequest = () => {
  const queryClient = useQueryClient();

  return useMutation<
    void,
    Error,
    | string
    | {
        targetId: string;
        recommendationId?: string;
        recommendationRequestId?: string;
      }
  >({
    mutationFn: async (input) => {
      const targetId = typeof input === 'string' ? input : input.targetId;
      const payload =
        typeof input === 'string'
          ? undefined
          : {
              recommendationId: input.recommendationId,
              recommendationRequestId: input.recommendationRequestId,
            };

      return friendService.sendFriendRequest(targetId, payload);
    },
    onSuccess: (_, input) => {
      const userId = typeof input === 'string' ? input : input.targetId;
      // Invalidate friend requests to show pending
      invalidateQueries(queryClient, [
        ['friend-suggestions'],
        [...queryKeys.friends.requests()] as unknown[],
        [...queryKeys.user.detail(userId)] as unknown[], // Update relationship status
      ]);
    },
  });
};

/**
 * Accept friend request
 */
export const useAcceptFriendRequest = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: async (requestId) => {
      return friendService.acceptFriendRequest(requestId);
    },
    onSuccess: () => {
      // Invalidate friend requests list
      invalidateQueries(queryClient, [
        [...queryKeys.friends.requests()] as unknown[],
        [...queryKeys.friends.all] as unknown[],
        [...queryKeys.user.all] as unknown[],
      ]);
    },
  });
};

/**
 * Reject friend request
 */
export const useRejectFriendRequest = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (requestId) => friendService.declineFriendRequest(requestId),
    onSuccess: () => {
      // Invalidate friend requests list
      queryClient.invalidateQueries({ queryKey: queryKeys.friends.requests() });
    },
  });
};

/**
 * Remove friend (unfriend)
 */
export const useRemoveFriend = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (userId) => friendService.removeFriend(userId),
    onSuccess: (_, userId) => {
      // Invalidate friends lists
      queryClient.invalidateQueries({ queryKey: queryKeys.friends.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.user.all });

      // Invalidate user detail to update relationship status
      queryClient.invalidateQueries({
        queryKey: queryKeys.user.detail(userId),
      });
    },
  });
};

/**
 * Block user
 */
export const useBlockUser = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (userId) => friendService.blockUser(userId),
    onSuccess: (_, userId) => {
      // Invalidate user detail
      queryClient.invalidateQueries({
        queryKey: queryKeys.user.detail(userId),
      });

      // Invalidate friends lists
      queryClient.invalidateQueries({ queryKey: queryKeys.friends.all });

      // Invalidate feeds (remove blocked user's posts)
      queryClient.invalidateQueries({ queryKey: queryKeys.feed.all });
    },
  });
};

/**
 * Unblock user
 */
export const useUnblockUser = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (userId) => friendService.unblockUser(userId),
    onSuccess: (_, userId) => {
      // Invalidate user detail
      queryClient.invalidateQueries({
        queryKey: queryKeys.user.detail(userId),
      });

      queryClient.invalidateQueries({
        queryKey: queryKeys.friends.blocked(),
      });
    },
  });
};
