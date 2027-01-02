'use client';

import { useAuth } from '@clerk/nextjs';
import { useQueryClient } from '@tanstack/react-query';
import {
  appPolicyTypes,
  getCurrentPolicyVersions,
  PolicySessionContext,
  usePolicySession,
  type Policy,
} from '@repo/shared';
import { usePathname } from 'next/navigation';
import { LoaderCircle, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { PolicyPanel } from '@/components/policies/policy-panel';

const policyAcceptanceCacheKey = (userId: string) =>
  `sentimeta:policy-acceptances:v1:${userId}`;

function readPolicyAcceptanceCache(userId: string): Policy[] | undefined {
  try {
    const raw = localStorage.getItem(policyAcceptanceCacheKey(userId));
    if (!raw) return undefined;

    const cache: unknown = JSON.parse(raw);
    if (
      !cache ||
      typeof cache !== 'object' ||
      !('schemaVersion' in cache) ||
      cache.schemaVersion !== 1 ||
      !('acceptances' in cache) ||
      !Array.isArray(cache.acceptances)
    )
      return undefined;

    const acceptedByType = new Map<
      string,
      { version: string; acceptedAt: string }
    >();
    for (const item of cache.acceptances) {
      if (
        item &&
        typeof item === 'object' &&
        'type' in item &&
        typeof item.type === 'string' &&
        'version' in item &&
        typeof item.version === 'string' &&
        'acceptedAt' in item &&
        typeof item.acceptedAt === 'string' &&
        item.acceptedAt.length > 0
      ) {
        acceptedByType.set(item.type, {
          version: item.version,
          acceptedAt: item.acceptedAt,
        });
      }
    }

    const current = getCurrentPolicyVersions();
    const appVersions = current.filter(({ type }) =>
      (appPolicyTypes as readonly string[]).includes(type),
    );
    if (
      !appVersions.every(
        ({ type, version }) => acceptedByType.get(type)?.version === version,
      )
    )
      return undefined;

    return current.map(({ type, version }) => {
      const accepted = acceptedByType.get(type);
      return {
        type,
        version,
        acceptedAt: accepted?.version === version ? accepted.acceptedAt : null,
      };
    });
  } catch {
    return undefined;
  }
}

function writePolicyAcceptanceCache(userId: string, policies: Policy[]) {
  try {
    const currentVersions = new Map(
      getCurrentPolicyVersions().map(({ type, version }) => [type, version]),
    );
    const acceptances = policies
      .filter(
        ({ type, version, acceptedAt }) =>
          acceptedAt && currentVersions.get(type) === version,
      )
      .map(({ type, version, acceptedAt }) => ({
        type,
        version,
        acceptedAt,
      }));
    localStorage.setItem(
      policyAcceptanceCacheKey(userId),
      JSON.stringify({ schemaVersion: 1, acceptances }),
    );
  } catch {
    // The policy flow still works when browser storage is unavailable.
  }
}

function PolicyCheckingScreen() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background text-foreground">
      <div
        role="status"
        className="flex items-center gap-2.5 text-sm text-muted-foreground"
      >
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        <span>Đang tải ứng dụng...</span>
      </div>
    </main>
  );
}

export function PolicyProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { isLoaded, sessionId, userId, signOut } = useAuth();
  // The system dashboard has its own authentication and role checks.
  const isDashboard =
    pathname === '/admin' || !!pathname?.startsWith('/admin/');
  if (!isLoaded) return isDashboard ? children : null;
  if (!sessionId || !userId) return children;

  return (
    <SignedInPolicyProvider
      key={sessionId}
      sessionId={sessionId}
      userId={userId}
      isDashboard={isDashboard}
      signOut={() => void signOut()}
    >
      {children}
    </SignedInPolicyProvider>
  );
}

function SignedInPolicyProvider({
  children,
  sessionId,
  userId,
  isDashboard,
  signOut,
}: {
  children: ReactNode;
  sessionId: string;
  userId: string;
  isDashboard: boolean;
  signOut: () => void;
}) {
  const queryClient = useQueryClient();
  const [cacheReady, setCacheReady] = useState(false);
  const session = usePolicySession(sessionId, cacheReady && !isDashboard);

  useEffect(() => {
    const cachedPolicies = readPolicyAcceptanceCache(userId);
    if (cachedPolicies) {
      queryClient.setQueryData(['policy-status', sessionId], cachedPolicies);
    }
    setCacheReady(true);
  }, [queryClient, sessionId, userId]);

  useEffect(() => {
    if (session.policies) writePolicyAcceptanceCache(userId, session.policies);
  }, [session.policies, userId]);

  if (isDashboard) return children;
  if (!cacheReady) return <PolicyCheckingScreen />;
  if (!session.policies && session.loading && !session.statusError) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background text-foreground">
        <div
          role="status"
          className="flex items-center gap-2.5 text-sm text-muted-foreground"
        >
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          <span>Đang tải ứng dụng...</span>
        </div>
      </main>
    );
  }
  if (session.policies && session.appPending.length === 0) {
    return (
      <PolicySessionContext.Provider value={session}>
        {children}
      </PolicySessionContext.Provider>
    );
  }

  return (
    <main data-testid="policy-gate" className="min-h-dvh bg-muted/50 text-foreground">
      <div className="mx-auto max-w-4xl px-4 py-7 sm:px-8 sm:py-12">
        <header className="mb-6 flex items-center gap-3 sm:mb-8 sm:gap-4">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck aria-hidden="true" className="size-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            Điều khoản và quyền riêng tư
          </h1>
        </header>
        <PolicyPanel
          key={session.revision}
          policies={session.appPending}
          loading={session.loading}
          submitting={session.submitting}
          error={session.statusError ?? session.submissionError}
          onRetry={() => {
            session.clearSubmissionError();
            void session.refresh();
          }}
          onAccept={() => void session.accept(session.appPending)}
          onBack={signOut}
        />
      </div>
    </main>
  );
}
