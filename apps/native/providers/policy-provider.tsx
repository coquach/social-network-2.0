import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@clerk/expo';
import { useQueryClient } from '@tanstack/react-query';
import {
  appPolicyTypes,
  getCurrentPolicyVersions,
  PolicySessionContext,
  usePolicySession,
  usePolicyStatus,
  type Policy,
} from '@repo/shared';
import { useEffect, useState, type ReactNode } from 'react';

const policyAcceptanceCacheKey = (userId: string) =>
  `sentimeta:policy-acceptances:v1:${userId}`;

function readPolicyAcceptanceCache(raw: string | null): Policy[] | undefined {
  if (!raw) return undefined;

  try {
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

function serializePolicyAcceptanceCache(policies: Policy[]) {
  const currentVersions = new Map(
    getCurrentPolicyVersions().map(({ type, version }) => [type, version]),
  );
  const acceptances = policies
    .filter(
      ({ type, version, acceptedAt }) =>
        acceptedAt && currentVersions.get(type) === version,
    )
    .map(({ type, version, acceptedAt }) => ({ type, version, acceptedAt }));

  return JSON.stringify({ schemaVersion: 1, acceptances });
}

export function NativePolicyProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn, sessionId, userId } = useAuth();
  const queryClient = useQueryClient();
  const [cacheIdentity, setCacheIdentity] = useState<string | null>(null);
  const identity =
    isLoaded && isSignedIn && sessionId && userId
      ? `${sessionId}:${userId}`
      : null;
  const cacheReady = !!identity && cacheIdentity === identity;
  const session = usePolicySession(
    cacheReady && sessionId ? sessionId : null,
    cacheReady,
  );

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !sessionId || !userId) {
      setCacheIdentity(null);
      return;
    }

    let active = true;
    const currentIdentity = `${sessionId}:${userId}`;
    void AsyncStorage.getItem(policyAcceptanceCacheKey(userId))
      .then((raw) => {
        if (!active) return;
        const cachedPolicies = readPolicyAcceptanceCache(raw);
        if (cachedPolicies) {
          queryClient.setQueryData(
            ['policy-status', sessionId],
            cachedPolicies,
          );
        }
        setCacheIdentity(currentIdentity);
      })
      .catch(() => {
        if (active) setCacheIdentity(currentIdentity);
      });

    return () => {
      active = false;
    };
  }, [isLoaded, isSignedIn, queryClient, sessionId, userId]);

  useEffect(() => {
    if (!userId || !session.policies) return;
    void AsyncStorage.setItem(
      policyAcceptanceCacheKey(userId),
      serializePolicyAcceptanceCache(session.policies),
    ).catch(() => {
      // Policy flow still works when device storage is unavailable.
    });
  }, [session.policies, userId]);

  return (
    <PolicySessionContext.Provider
      value={isSignedIn && cacheReady ? session : null}
    >
      {children}
    </PolicySessionContext.Provider>
  );
}

export function useNativeAppPolicyReady() {
  const session = usePolicyStatus();
  return !!session?.policies && session.appPending.length === 0;
}
