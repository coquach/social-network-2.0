import { AssistantWorkspace } from '@/components/chatbot/assistant-workspace';
import { Loader2 } from 'lucide-react';
import { Suspense } from 'react';

export const metadata = {
  title: 'Sentimeta AI | Assistant Workspace',
};

export default function AssistantPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full w-full items-center justify-center gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span className="text-sm">Đang mở trợ lý AI...</span>
        </div>
      }
    >
      <AssistantWorkspace />
    </Suspense>
  );
}
