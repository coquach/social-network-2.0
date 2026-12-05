'use client';

import { useAuth } from '@clerk/nextjs';
import {
  aiPolicyType,
  isPolicySessionExpired,
  type useAssistantPolicyGate,
} from '@repo/shared';
import { ShieldCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { PolicyPanel } from './policy-panel';

export function AssistantPolicyDialog({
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
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="flex max-h-[calc(100dvh-1.5rem)] flex-col gap-0 overflow-y-auto rounded-2xl border-border bg-card p-0 sm:max-w-[44rem] [&>[data-slot=dialog-close]]:text-muted-foreground"
        aria-describedby={undefined}
      >
        <header className="flex shrink-0 items-center gap-3 px-4 py-5 pr-10 sm:px-7 sm:py-6 sm:pr-12">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </div>
          <DialogTitle className="text-lg leading-snug text-slate-950 sm:text-xl dark:text-slate-100">
            Giới hạn trách nhiệm của Trợ lý AI
          </DialogTitle>
        </header>
        <PolicyPanel
          key={session.revision}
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
      </DialogContent>
    </Dialog>
  );
}
