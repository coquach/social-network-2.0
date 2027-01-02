'use client';

import { useAuth } from '@clerk/nextjs';
import { useEffect, useRef } from 'react';
import { initializeWebApiClient } from '@/lib/api-client-init';

/**
 * Provider that initializes the shared API client with Clerk authentication
 * Must be rendered inside ClerkProvider to access auth token
 */
export function ApiClientProvider({ children }: { children: React.ReactNode }) {
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  const initializedRef = useRef(false);

  getTokenRef.current = getToken;

  // Initialize synchronously on the first client render so SSR HTML is never
  // blocked and child queries/effects immediately see a ready API client.
  if (typeof window !== 'undefined' && !initializedRef.current) {
    initializeWebApiClient(() => getTokenRef.current());
    initializedRef.current = true;
  }

  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  return <>{children}</>;
}
