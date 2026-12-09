import { usePolicyStatus, type PolicyType } from '@repo/shared';
import { useRouter } from 'expo-router';
import { PolicyPanel } from './policy-panel';

export function SettingsPolicyDocument({
  type,
  title,
}: {
  type: PolicyType;
  title: string;
}) {
  const router = useRouter();
  const session = usePolicyStatus();
  const policy = session?.policies?.find((item) => item.type === type);
  return (
    <PolicyPanel
      title={title}
      policies={policy ? [policy] : []}
      error={policy ? undefined : new Error('Policy unavailable')}
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace('/settings')
      }
      backLabel="Quay lại"
    />
  );
}
