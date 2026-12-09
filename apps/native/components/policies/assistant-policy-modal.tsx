import { useAuth } from '@clerk/expo';
import {
  aiPolicyType,
  isPolicySessionExpired,
  type useAssistantPolicyGate,
} from '@repo/shared';
import { Modal } from 'react-native';
import { PolicyPanel } from './policy-panel';

export function AssistantPolicyModal({
  gate,
  onBack,
}: {
  gate: ReturnType<typeof useAssistantPolicyGate>;
  onBack: () => void;
}) {
  const { signOut } = useAuth();
  const { session } = gate;
  if (!session || !gate.show) return null;
  const policy = session.policies?.find(({ type }) => type === aiPolicyType);
  const error = session.statusError ?? session.submissionError;
  const close = () => {
    session.clearSubmissionError();
    if (gate.reviewing) gate.setReviewing(false);
    else onBack();
  };

  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <PolicyPanel
        key={session.revision}
        title="Giới hạn trách nhiệm của Trợ lý AI"
        policies={policy ? [policy] : []}
        ai
        loading={gate.loading}
        submitting={session.submitting}
        error={error}
        onRetry={() => {
          session.clearSubmissionError();
          void session.refresh();
        }}
        onAccept={
          session.aiPending.length
            ? () => {
                void session.accept(session.aiPending).then((accepted) => {
                  if (accepted) {
                    gate.setReviewing(false);
                    gate.setReadOnly(false);
                  }
                });
              }
            : undefined
        }
        onBack={close}
        onSignOut={
          isPolicySessionExpired(error) ? () => void signOut() : undefined
        }
        onHistory={
          !gate.loading && !gate.reviewing
            ? () => {
                session.clearSubmissionError();
                gate.setReadOnly(true);
              }
            : undefined
        }
      />
    </Modal>
  );
}
