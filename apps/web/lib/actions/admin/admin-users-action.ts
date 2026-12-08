import { getApiClient } from "@repo/shared";
import type { AdminSystemUserDTO } from '@/models/user/admin-userDTO';
import { PageResponse, Pagination } from "@repo/shared";
import {
  
  SystemRole,
  SystemUserDTO,
  UserStatus,
} from '@repo/shared';

export interface SystemUserFilter extends Pagination {
  query?: string;
  role?: SystemRole;
  status?: UserStatus;
}
export const getSystemUsers = async (
  token: string,
  filter: SystemUserFilter,
): Promise<PageResponse<AdminSystemUserDTO>> => {
  try {
    const response = await getApiClient().get<PageResponse<AdminSystemUserDTO>>(
      `users/admin/system-users`,
      {
        params: filter,
      },
    );
    return response;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const createSystemUser = async (
  token: string,
  data: any
): Promise<SystemUserDTO> => {
  try {
    const response = await getApiClient().post<SystemUserDTO>(
      `users/admin/system-users`,
      data,
      {},
    );
    return response as any;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const updateSystemUserRole = async (
  token: string,
  userId: string,
  role: SystemRole,
): Promise<boolean> => {
  try {
    const response = await getApiClient().patch<boolean>(
      `users/admin/system-users/${userId}/role`,
      { role },
      {},
    );
    return response as any;
  } catch (error) {
    console.error(error);
    throw error;
  }
};

export const banUser = async (
  token: string,
  userId: string,
): Promise<boolean> => {
  try {
    const response = await getApiClient().post<boolean>(
      `users/admin/${userId}/ban`,
      {},
      {},
    );
    return response as any;
  } catch (error) {
    console.error(error);
    throw error;
  }
};
export const unbanUser = async (
  token: string,
  userId: string,
): Promise<boolean> => {
  try {
    const response = await getApiClient().post<boolean>(
      `users/admin/${userId}/unban`,
      {},
      {},
    );
    return response as any;
  } catch (error) {
    console.error(error);
    throw error;
  }
};
