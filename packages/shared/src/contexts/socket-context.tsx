'use client';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useQueryClient } from '@tanstack/react-query';
import { mutationKeys, queryKeys } from '../hooks/query-keys';
import type { MessageDTO } from '../types/message.types';

export interface SocketProviderProps {
  children: React.ReactNode;
  url: string;
  getToken: () => Promise<string | null>;
}

type SocketsContextType = {
  chatSocket: Socket | null;
  chatConnected: boolean;
};

const SocketContext = createContext<SocketsContextType>({
  chatSocket: null,
  chatConnected: false,
});

export const SocketProvider = ({ children, url, getToken }: SocketProviderProps) => {
  const [chatSocket, setChatSocket] = useState<Socket | null>(null);
  const [chatConnected, setChatConnected] = useState(false);
  const queryClient = useQueryClient();
  const getTokenRef = React.useRef(getToken);

  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  useEffect(() => {
    const HEARTBEAT_INTERVAL_MS = 20_000;
    const TOKEN_REFRESH_INTERVAL_MS = 25 * 60 * 1000; // Refresh before BE's 60m MAX_SESSION_AGE_MS

    let chatHeartbeat: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let lastTokenRefreshAt = 0;
    let isRefreshingHeartbeatToken = false;

    const normalizedUrl = url.replace(/\/+$/, '');
    const socketUrl = normalizedUrl.endsWith('/chat')
      ? normalizedUrl
      : `${normalizedUrl}/chat`;

    const clearHeartbeat = () => {
      if (chatHeartbeat) {
        clearInterval(chatHeartbeat);
        chatHeartbeat = null;
      }
    };

    const clearReconnectTimer = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const scheduleReconnect = (delayMs: number) => {
      clearReconnectTimer();
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!chatSocketInstance.connected) {
          chatSocketInstance.connect();
        }
      }, delayMs);
    };

    const chatSocketInstance = io(socketUrl, {
      auth: async (cb) => {
        try {
          const token = await getTokenRef.current();
          cb({ token });
        } catch {
          cb({ token: null });
        }
      },
      transports: ['websocket'],
    });

    const emitHeartbeat = async () => {
      if (!chatSocketInstance.connected) return;

      const now = Date.now();
      if (
        !isRefreshingHeartbeatToken &&
        now - lastTokenRefreshAt >= TOKEN_REFRESH_INTERVAL_MS
      ) {
        isRefreshingHeartbeatToken = true;
        try {
          const token = await getTokenRef.current();
          if (chatSocketInstance.connected) {
            if (token) {
              lastTokenRefreshAt = Date.now();
              chatSocketInstance.emit('heartbeat', { token });
            } else {
              chatSocketInstance.emit('heartbeat');
            }
          }
        } catch {
          if (chatSocketInstance.connected) {
            chatSocketInstance.emit('heartbeat');
          }
        } finally {
          isRefreshingHeartbeatToken = false;
        }
        return;
      }

      chatSocketInstance.emit('heartbeat');
    };

    const handleConnect = () => {
      clearReconnectTimer();
      setChatConnected(true);
      lastTokenRefreshAt = Date.now();
      chatSocketInstance.emit('heartbeat');

      clearHeartbeat();
      chatHeartbeat = setInterval(() => {
        void emitHeartbeat();
      }, HEARTBEAT_INTERVAL_MS);
    };

    const handleDisconnect = (reason?: string) => {
      setChatConnected(false);
      clearHeartbeat();
      // Socket.IO does not auto-reconnect after "io server disconnect"
      if (reason === 'io server disconnect') {
        scheduleReconnect(1_500);
      }
    };

    const handleAuthExpired = () => {
      setChatConnected(false);
      clearHeartbeat();
      lastTokenRefreshAt = 0;
      scheduleReconnect(1_000);
    };

    chatSocketInstance.on('connect', handleConnect);
    chatSocketInstance.on('disconnect', handleDisconnect);
    chatSocketInstance.on('auth.expired', handleAuthExpired);

    // Realtime event listeners to mutate cache
    const handleNewMessage = (payload: MessageDTO | { message: MessageDTO }) => {
      const message = payload && ('message' in payload ? payload.message : payload);
      const convId = message?.conversationId;
      if (convId && (!message._id || !queryClient.isMutating({
        mutationKey: mutationKeys.messages.sendTo(convId),
      }))) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.messages.list(convId),
        });
      }
      queryClient.invalidateQueries({
        queryKey: queryKeys.conversations.all,
      });
    };

    chatSocketInstance.on('message.new', handleNewMessage);
    chatSocketInstance.on('new_message', handleNewMessage);

    setChatSocket(chatSocketInstance);

    return () => {
      clearReconnectTimer();
      clearHeartbeat();
      chatSocketInstance.off('connect', handleConnect);
      chatSocketInstance.off('disconnect', handleDisconnect);
      chatSocketInstance.off('auth.expired', handleAuthExpired);
      chatSocketInstance.off('message.new', handleNewMessage);
      chatSocketInstance.off('new_message', handleNewMessage);
      chatSocketInstance.disconnect();
    };
  }, [url, queryClient]);

  return (
    <SocketContext.Provider value={{ chatSocket, chatConnected }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
