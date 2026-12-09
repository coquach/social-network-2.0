import { z } from 'zod';
import { GroupCategory, GroupPrivacy, MediaType } from '../types/enums';

export const GroupMediaInputSchema = z.object({
  type: z.enum(MediaType),
  url: z.url(),
  publicId: z.string().optional(),
});

export const CreateGroupInputSchema = z.object({
  name: z.string().max(100, 'Group name is too long!'),
  description: z.string().max(1000, 'Description is too long!').optional(),
  avatar: GroupMediaInputSchema.optional(),
  coverImage: GroupMediaInputSchema.optional(),
  privacy: z.enum(GroupPrivacy),
  category: z.enum(GroupCategory).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(15, 'Tối đa 15 thẻ').optional(),
  rules: z.string().max(2000, 'Rules is too long!').optional(),
  groupCategoryId: z.string().optional(),
});

export const UpdateGroupInputSchema = CreateGroupInputSchema.partial().extend({});

export const CreateGroupReportInputSchema = z.object({
  reason: z.string().min(1, 'Reason is required'),
});

export const GroupSettingSchema = z.object({
  requiredPostApproval: z.boolean().optional(),
  maxMembers: z.number().optional(),
  requireAdminApprovalToJoin: z.boolean().optional(),
  allowMemberInvite: z.boolean().optional(),
});
