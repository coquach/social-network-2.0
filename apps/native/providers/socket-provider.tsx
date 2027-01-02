import { useAuth } from "@clerk/expo";
import React from "react";
import { AppState, type AppStateStatus } from "react-native";
import { io, type Socket } from "socket.io-client";
import { getFreshClerkToken } from "~/utils/clerk-auth";
import { useNativeAppPolicyReady } from "./policy-provider";

type SocketContextValue = {
  chatSocket: Socket | null;
  chatConnected: boolean;
};

const SocketContext = React.createContext<SocketContextValue>({
  chatSocket: null,
  chatConnected: false,
});

type SocketProviderProps = {
  children: React.ReactNode;
};

export function NativeSocketProvider({ children }: SocketProviderProps) {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const appReady = useNativeAppPolicyReady();
  const getTokenRef = React.useRef(getToken);
  const appStateRef = React.useRef<AppStateStatus>(AppState.currentState);
  const [chatConnected, setChatConnected] = React.useState(false);
  const [chatSocket, setChatSocket] = React.useState<Socket | null>(null);

  const debugLog = React.useCallback((event: string, details?: unknown) => {
    if (!__DEV__) {
      return;
    }

    if (details === undefined) {
      console.log(`[Native Chat Socket] ${event}`);
      return;
    }

    console.log(`[Native Chat Socket] ${event}`, details);
  }, []);

  React.useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  React.useEffect(() => {
    if (!isLoaded || !isSignedIn || !appReady) {
      setChatSocket(null);
      setChatConnected(false);
      return;
    }

    const wsURL = process.env.EXPO_PUBLIC_WS_URL;
    if (!wsURL) {
      throw new Error(
        "Add EXPO_PUBLIC_WS_URL to the native env configuration.",
      );
    }

    const HEARTBEAT_INTERVAL_MS = 20_000;
    const TOKEN_REFRESH_INTERVAL_MS = 25 * 60 * 1000; // Refresh before BE's 60m MAX_SESSION_AGE_MS

    let heartbeat: ReturnType<typeof setInterval> | null = null;
    let serverDisconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let lastTokenRefreshAt = 0;
    let isRefreshingHeartbeatToken = false;

    const normalizedWsUrl = wsURL.replace(/\/+$/, "");
    const socketUrl = normalizedWsUrl.endsWith("/chat")
      ? normalizedWsUrl
      : `${normalizedWsUrl}/chat`;

    const socket = io(socketUrl, {
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 5_000,
      auth: async (cb) => {
        try {
          const token = await getFreshClerkToken(getTokenRef.current, {
            skipCache: true,
          });
          cb({ token });
        } catch {
          cb({ token: null });
        }
      },
    });

    const emitHeartbeat = async (forceTokenRefresh = false) => {
      if (!socket.connected) {
        return;
      }

      const now = Date.now();
      const shouldRefreshToken =
        forceTokenRefresh ||
        now - lastTokenRefreshAt >= TOKEN_REFRESH_INTERVAL_MS;

      if (shouldRefreshToken && !isRefreshingHeartbeatToken) {
        isRefreshingHeartbeatToken = true;
        try {
          const token = await getFreshClerkToken(getTokenRef.current, {
            skipCache: true,
          });
          if (socket.connected) {
            if (token) {
              lastTokenRefreshAt = Date.now();
              debugLog("emit heartbeat with refreshed token", {
                socketId: socket.id,
              });
              socket.emit("heartbeat", { token });
            } else {
              socket.emit("heartbeat");
            }
          }
        } catch {
          if (socket.connected) {
            socket.emit("heartbeat");
          }
        } finally {
          isRefreshingHeartbeatToken = false;
        }
        return;
      }

      debugLog("emit heartbeat", { socketId: socket.id });
      socket.emit("heartbeat");
    };

    const startHeartbeat = () => {
      if (heartbeat) {
        clearInterval(heartbeat);
      }

      heartbeat = setInterval(() => {
        void emitHeartbeat();
      }, HEARTBEAT_INTERVAL_MS);

      debugLog("start heartbeat interval", { socketId: socket.id });
    };

    const stopHeartbeat = () => {
      if (heartbeat) {
        clearInterval(heartbeat);
        heartbeat = null;
        debugLog("stop heartbeat interval", { socketId: socket.id });
      }
    };

    const handleConnect = () => {
      setChatConnected(true);
      lastTokenRefreshAt = Date.now();
      debugLog("connected", {
        socketId: socket.id,
        transport: socket.io.engine.transport.name,
      });
      void emitHeartbeat();
      startHeartbeat();
    };

    const handleDisconnect = (reason: string) => {
      setChatConnected(false);
      debugLog("disconnected", { socketId: socket.id, reason });
      stopHeartbeat();

      // Socket.IO does not auto-reconnect after "io server disconnect"
      if (
        reason === "io server disconnect" &&
        appStateRef.current === "active"
      ) {
        if (serverDisconnectTimer) {
          clearTimeout(serverDisconnectTimer);
        }
        serverDisconnectTimer = setTimeout(() => {
          serverDisconnectTimer = null;
          if (!socket.connected && appStateRef.current === "active") {
            debugLog("reconnecting after io server disconnect");
            socket.connect();
          }
        }, 1_500);
      }
    };

    const handleAuthExpired = () => {
      setChatConnected(false);
      lastTokenRefreshAt = 0;
      debugLog("auth expired, scheduling reconnect", { socketId: socket.id });
      stopHeartbeat();

      if (appStateRef.current === "active") {
        if (serverDisconnectTimer) {
          clearTimeout(serverDisconnectTimer);
        }
        serverDisconnectTimer = setTimeout(() => {
          serverDisconnectTimer = null;
          if (!socket.connected && appStateRef.current === "active") {
            debugLog("reconnecting after auth.expired");
            socket.connect();
          }
        }, 1_000);
      }
    };

    const handleConnectError = (error: Error) => {
      setChatConnected(false);
      debugLog("connect error", {
        name: error.name,
        message: error.message,
        stack: error.stack,
      });
      stopHeartbeat();
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("auth.expired", handleAuthExpired);
    socket.on("connect_error", handleConnectError);

    const appStateSubscription = AppState.addEventListener(
      "change",
      (nextAppState) => {
        const previousAppState = appStateRef.current;
        appStateRef.current = nextAppState;
        debugLog("app state changed", {
          previousAppState,
          nextAppState,
          connected: socket.connected,
          active: socket.active,
        });

        const becameActive =
          previousAppState.match(/inactive|background/) &&
          nextAppState === "active";

        if (becameActive) {
          if (socket.connected) {
            debugLog("app active with live socket, re-emitting heartbeat", {
              socketId: socket.id,
            });
            void emitHeartbeat();
            startHeartbeat();
            return;
          }

          if (!socket.active) {
            debugLog("app active, reconnecting socket");
            socket.connect();
          }
          return;
        }

        if (nextAppState === "background") {
          debugLog("app background, disconnecting socket", {
            socketId: socket.id,
          });
          if (serverDisconnectTimer) {
            clearTimeout(serverDisconnectTimer);
            serverDisconnectTimer = null;
          }
          stopHeartbeat();

          if (socket.connected || socket.active) {
            socket.disconnect();
          }
        }
      },
    );

    setChatSocket(socket);
    debugLog("socket instance created", { wsURL: socketUrl });

    return () => {
      debugLog("cleanup socket provider", { socketId: socket.id });
      if (serverDisconnectTimer) {
        clearTimeout(serverDisconnectTimer);
        serverDisconnectTimer = null;
      }
      stopHeartbeat();

      appStateSubscription.remove();
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("auth.expired", handleAuthExpired);
      socket.off("connect_error", handleConnectError);
      socket.disconnect();
    };
  }, [appReady, debugLog, isLoaded, isSignedIn]);

  React.useEffect(() => {
    if (isLoaded && isSignedIn) {
      return;
    }

    setChatSocket(null);
    setChatConnected(false);
  }, [isLoaded, isSignedIn]);

  const value = React.useMemo(
    () => ({
      chatSocket,
      chatConnected,
    }),
    [chatConnected, chatSocket],
  );

  return (
    <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
  );
}

export function useSocket() {
  return React.useContext(SocketContext);
}
