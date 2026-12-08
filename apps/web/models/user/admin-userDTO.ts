import type { SystemUserDTO, UserTrustStatsDTO } from '@repo/shared';

export type { UserTrustStatsDTO } from '@repo/shared';

export interface AdminSystemUserDTO extends SystemUserDTO {
  trustStats?: UserTrustStatsDTO | null;
}
