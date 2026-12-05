/**
 * User Service
 * Platform-agnostic user-related API operations
 */

import { getApiClient } from '../client';
import type {
  UserDTO,
  UserProfile,
  UpdateUserInput,
  CursorPageResponse,
} from '../../types';

export const userService = {
  /**
   * Get current authenticated user profile
   */
  async getCurrentUser(): Promise<UserProfile> {
    return getApiClient().get('/users/current');
  },

  /**
   * Get user by ID
   */
  async getUser(userId: string): Promise<UserProfile> {
    return getApiClient().get(`/users/${userId}`);
  },

  /**
   * Update user profile (supports JSON or FormData when uploading avatarUrl for Clerk sync)
   */
  async updateProfile(data: UpdateUserInput | FormData): Promise<UserDTO> {
    return getApiClient().patch('/users', data);
  },

  /**
   * Search users
   */
  async searchUsers(params: {
    query: string;
    cursor?: string;
    limit?: number;
  }): Promise<CursorPageResponse<UserDTO>> {
    return getApiClient().getCursorPage('/users/search', { params });
  },

  /**
   * Send friend request
   */
  async sendFriendRequest(userId: string): Promise<void> {
    return getApiClient().post(`/social/request/${userId}`, {});
  },

  /**
   * Accept friend request
   */
  async acceptFriendRequest(requesterId: string): Promise<void> {
    return getApiClient().post(`/social/accept/${requesterId}`, {});
  },

  /**
   * Reject friend request
   */
  async rejectFriendRequest(requesterId: string): Promise<void> {
    return getApiClient().post(`/social/decline/${requesterId}`, {});
  },

  /**
   * Remove friend
   */
  async removeFriend(userId: string): Promise<void> {
    return getApiClient().post(`/social/remove/${userId}`, {});
  },

  /**
   * Get pending friend requests
   */
  async getFriendRequests(params?: {
    cursor?: string;
    limit?: number;
  }): Promise<CursorPageResponse<any>> {
    return getApiClient().getCursorPage('/social/requests', { params });
  },

  /**
   * Block user
   */
  async blockUser(userId: string): Promise<void> {
    return getApiClient().post(`/social/block/${userId}`, {});
  },

  /**
   * Unblock user
   */
  async unblockUser(userId: string): Promise<void> {
    return getApiClient().post(`/social/unblock/${userId}`, {});
  },
};
