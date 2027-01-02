import { useAuth } from '@clerk/expo';
import {
  StreamVideo,
  StreamVideoClient,
  User,
} from '@stream-io/video-react-native-sdk';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useCurrentUser, useIssueUserMediaToken } from '@repo/shared';
import { AppLoadingOverlay } from '~/components/ui/app-loading';
import { useNativeAppPolicyReady } from './policy-provider';

const apiKey = process.env.EXPO_PUBLIC_STREAM_API_KEY!;

type CallProviderProps = {
  children: React.ReactNode;
};

export const CallClientContext = React.createContext<StreamVideoClient | null>(null);

export function useCallClient() {
  return React.useContext(CallClientContext);
}

export function CallProvider({ children }: CallProviderProps) {
  const { userId, isLoaded } = useAuth();
  const appReady = useNativeAppPolicyReady();
  const { data: currentUser } = useCurrentUser({ enabled: appReady });
  const { mutateAsync: issueToken } = useIssueUserMediaToken();
  const [client, setClient] = useState<StreamVideoClient | null>(null);
  const clientRef = useRef<StreamVideoClient | null>(null);
  // Track previous userId so we can force-disconnect on identity change
  const prevUserIdRef = useRef<string | null>(null);

  const hasCurrentUser = Boolean(currentUser);
  const firstName = currentUser?.firstName;
  const lastName = currentUser?.lastName;
  const avatarUrl = currentUser?.avatarUrl;

  const user = useMemo<User | null>(() => {
    if (!appReady || !userId || !hasCurrentUser) return null;
    return {
      id: userId,
      type: 'authenticated',
      name: `${firstName ?? ''} ${lastName ?? ''}`.trim() || userId,
      image: avatarUrl ?? undefined,
    };
  }, [appReady, userId, hasCurrentUser, firstName, lastName, avatarUrl]);

  useEffect(() => {
    let active = true;

    async function initClient() {
      const activeClient = clientRef.current;

      if (!isLoaded || !user) {
        prevUserIdRef.current = null;
        if (activeClient) {
          clientRef.current = null;
          await activeClient.disconnectUser().catch(() => {});
          if (active) setClient(null);
        }
        return;
      }

      // Already connected for the same user
      if (prevUserIdRef.current === user.id && activeClient) {
        return;
      }

      // Force-disconnect if the identity changed (logout → different login)
      if (prevUserIdRef.current && prevUserIdRef.current !== user.id && activeClient) {
        prevUserIdRef.current = null;
        clientRef.current = null;
        await activeClient.disconnectUser().catch(() => {});
        if (active) setClient(null);
      }

      try {
        // Use tokenProvider callback instead of a static token so the SDK
        // can automatically re-fetch when the token expires (fixes >1h sessions).
        const tokenProvider = async () => {
          const { token } = await issueToken();
          return token;
        };

        if (!active) return;

        const streamClient = StreamVideoClient.getOrCreateInstance({
          apiKey,
          user: user as any,
          tokenProvider,
        });

        clientRef.current = streamClient;
        prevUserIdRef.current = user.id ?? null;
        setClient(streamClient);
      } catch (error) {
        console.error('[CallProvider] Failed to initialize Stream client:', error);
      }
    }

    void initClient();

    return () => {
      active = false;
    };
  }, [isLoaded, user, issueToken]);

  useEffect(() => {
    return () => {
      const activeClient = clientRef.current;
      clientRef.current = null;
      if (activeClient) {
        void activeClient.disconnectUser().catch(() => {});
      }
    };
  }, []);

  if (!isLoaded) {
    return <AppLoadingOverlay visible label="Đang tải..." />;
  }

  if (!client) {
    return (
      <CallClientContext.Provider value={null}>
        {children}
      </CallClientContext.Provider>
    );
  }

  return (
    <CallClientContext.Provider value={client}>
      <StreamVideo client={client}>{children}</StreamVideo>
    </CallClientContext.Provider>
  );
}
