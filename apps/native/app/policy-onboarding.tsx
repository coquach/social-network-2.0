import { useAuth } from '@clerk/expo';
import { usePolicyStatus } from '@repo/shared';
import { AppLoadingOverlay } from '~/components/ui/app-loading';
import { PolicyPanel } from '~/components/policies/policy-panel';

export default function PolicyOnboardingScreen() {
  const { signOut, sessionId } = useAuth();
  const session = usePolicyStatus();
  if (!session || (!session.policies && session.loading)) {
    return (
      <AppLoadingOverlay
        visible
        label="Đang tải"
        description="Đang kiểm tra trạng thái điều khoản của bạn."
      />
    );
  }

  return (
    <PolicyPanel
      key={`${sessionId}:${session.revision}`}
      title="Điều khoản và quyền riêng tư"
      policies={session.appPending}
      loading={session.loading}
      submitting={session.submitting}
      error={session.statusError ?? session.submissionError}
      onRetry={() => {
        session.clearSubmissionError();
        void session.refresh();
      }}
      onAccept={() => void session.accept(session.appPending)}
      onBack={() => void signOut()}
    />
  );
}
