/**
 * Post Service
 * Platform-agnostic post-related API operations
 */

import { getApiClient } from '../client';
import {
  Emotion,
  PostGroupStatus,
  TargetType,
} from '../../types/enums';
import type {
  PostDTO,
  CreatePostInput,
  UpdatePostInput,
  SharePostInput,
  CursorPageResponse,
  CreateReactionInput,
  RemoveReactionInput,
  EditHistoryDTO,
  PostSnapshotDTO,
  SharePostDTO,
} from '../../types';

/**
 * Query params for getting posts with emotion filter
 */
export interface GetPostQueryParams {
  cursor?: string;
  limit?: number;
  feeling?: Emotion;
}

/**
 * Query params for getting group posts
 */
export interface GetGroupPostQueryParams {
  cursor?: string;
  limit?: number;
  mainEmotion?: Emotion;
  status?: PostGroupStatus;
}

type GroupPostResponse = Omit<PostDTO, 'id'> & {
  id?: string;
  postId?: string;
  _id?: string;
};

/**
 * Response for creating post in group (with approval status)
 */
export interface CreatePostInGroupResponse {
  post: PostDTO;
  status: PostGroupStatus;
  message: string;
}

export const postService = {
  /**
   * Get single post by ID
   */
  async getPost(postId: string): Promise<PostDTO> {
    return getApiClient().get(`/posts/${postId}`);
  },

  /**
   * Get current user's posts (paginated)
   */
  async getMyPosts(
    params?: GetPostQueryParams,
  ): Promise<CursorPageResponse<PostSnapshotDTO>> {
    return getApiClient().getCursorPage('/posts/me', { params });
  },

  /**
   * Get user's posts by userId (paginated)
   */
  async getUserPosts(
    userId: string,
    params?: GetPostQueryParams,
  ): Promise<CursorPageResponse<PostSnapshotDTO>> {
    return getApiClient().getCursorPage(`/posts/user/${userId}`, { params });
  },

  /**
   * Get group posts (paginated)
   */
  async getGroupPosts(
    groupId: string,
    params?: GetGroupPostQueryParams,
  ): Promise<CursorPageResponse<PostDTO>> {
    const page = await getApiClient().getCursorPage<GroupPostResponse>(
      `/groups/${groupId}/posts`,
      { params },
    );

    return {
      ...page,
      data: page.data.flatMap((post) => {
        const id = post.postId || post.id || post._id;
        return id ? [{ ...post, id }] : [];
      }),
    };
  },

  /**
   * Create new post
   */
  async createPost(data: CreatePostInput): Promise<PostDTO> {
    return getApiClient().post('/posts', data);
  },

  /**
   * Create post in group (may require approval)
   */
  async createPostInGroup(
    data: CreatePostInput,
  ): Promise<CreatePostInGroupResponse> {
    const { groupId, ...payload } = data;
    return getApiClient().post(`/groups/${groupId}/posts`, payload);
  },

  /**
   * Update existing post
   */
  async updatePost(postId: string, data: UpdatePostInput): Promise<PostDTO> {
    return getApiClient().patch(`/posts/${postId}`, data);
  },

  /**
   * Delete post
   */
  async deletePost(postId: string): Promise<void> {
    return getApiClient().delete(`/posts/${postId}`);
  },

  /**
   * Approve post in group (moderator action)
   */
  async approvePostInGroup(postId: string, groupId: string): Promise<boolean> {
    return this.moderationPostInGroup(postId, groupId, 'approve');
  },

  /**
   * Reject post in group (moderator action)
   */
  async rejectPostInGroup(postId: string, groupId: string): Promise<boolean> {
    return this.moderationPostInGroup(postId, groupId, 'reject');
  },

  /**
   * Get post edit history
   */
  async getPostEditHistory(postId: string): Promise<EditHistoryDTO[]> {
    return getApiClient().get(`/posts/${postId}/edit-histories`);
  },

  /**
   * React to post
   */
  async reactToPost(data: CreateReactionInput): Promise<void> {
    return getApiClient().post('/reactions', {
      ...data,
      targetType: data.targetType ?? TargetType.POST,
    });
  },

  /**
   * Remove reaction from post
   */
  async removeReaction(data: RemoveReactionInput): Promise<void> {
    return getApiClient().delete('/reactions', {
      data: {
        ...data,
        targetType: data.targetType ?? TargetType.POST,
      },
    });
  },

  /**
   * Share post
   */
  async sharePost(data: SharePostInput): Promise<SharePostDTO> {
    return getApiClient().post('/shares', data);
  },

  /**
   * Get post reactions (paginated)
   */
  async getPostReactions(
    postId: string,
    params?: { reactionType?: string; cursor?: string; limit?: number },
  ): Promise<CursorPageResponse<any>> {
    return getApiClient().getCursorPage('/reactions', {
      params: {
        targetId: postId,
        targetType: TargetType.POST,
        ...params,
      },
    });
  },

  async moderationPostInGroup(
    postId: string,
    groupId: string,
    action: 'approve' | 'reject',
  ): Promise<boolean> {
    return getApiClient().post(`/groups/${groupId}/posts/${postId}/moderation`, {
      action,
    });
  },
};
