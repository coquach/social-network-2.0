import { z } from 'zod';

export const appPolicyTypes = ['terms_of_service', 'privacy_policy'] as const;
export const aiPolicyType = 'ai_chat_disclaimer';
const types = [...appPolicyTypes, aiPolicyType] as const;

const policySchema = z.object({
  type: z.enum(types),
  version: z.string().min(1).max(32),
  acceptedAt: z.string().min(1).nullable(),
});

export type Policy = z.infer<typeof policySchema>;
export type PolicyType = Policy['type'];

export const policyStatusSchema = z.object({
  policies: z
    .array(policySchema)
    .refine(
      (policies) =>
        policies.length === types.length &&
        types.every((type) => policies.some((policy) => policy.type === type)),
    ),
});

const errorSchema = z.object({
  code: z.string().optional(),
  requiredPolicies: z.array(policySchema).optional(),
  policies: z.array(policySchema).optional(),
});

export function readPolicyError(body: unknown) {
  const result = errorSchema.safeParse(body);
  return result.success ? result.data : undefined;
}

export function pendingPolicies(policies: Policy[], scope: 'app' | 'ai') {
  return policies.filter(
    ({ type, acceptedAt }) =>
      acceptedAt === null &&
      (scope === 'ai' ? type === aiPolicyType : type !== aiPolicyType),
  );
}

export function gatewayBaseUrl(baseUrl: string) {
  const url = baseUrl.replace(/\/+$/, '');
  return url.endsWith('/api/v1') ? url : `${url}/api/v1`;
}
