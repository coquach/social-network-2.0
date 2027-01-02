'use client';

import { useEffect, useMemo } from 'react';
import type { Socket } from 'socket.io-client';
import { useSocket } from '../contexts/socket-context';
import { usePresenceStore, type PresenceStatus } from '../store/usePresenceStore';

type SocketPresenceState = {
  counts: Map<string, number>;
  attached: boolean;
  handleConnect: () => void;
  handleSnapshot: (
    payload: Record<string, { status?: string; lastSeen?: string | null }>,
  ) => void;
  handleUpdate: (payload: {
    userId?: string;
    status?: string;
    lastSeen?: string | null;
  }) => void;
};

const socketPresenceStates = new WeakMap<Socket, SocketPresenceState>();

const normalizePresenceStatus = (status: unknown): PresenceStatus => {
  if (typeof status !== 'string') return 'offline';
  const lowered = status.toLowerCase();
  if (lowered === 'online' || lowered === 'away' || lowered === 'offline') {
    return lowered;
  }
  return 'offline';
};

const getOrCreateSocketPresenceState = (socket: Socket): SocketPresenceState => {
  const existing = socketPresenceStates.get(socket);
  if (existing) return existing;

  const counts = new Map<string, number>();

  const state: SocketPresenceState = {
    counts,
    attached: false,
    handleConnect: () => {
      const activeIds = Array.from(counts.keys());
      if (activeIds.length > 0) {
        socket.emit('presence.subscribe', { userIds: activeIds });
      }
    },
    handleSnapshot: (payload) => {
      if (!payload || typeof payload !== 'object') return;
      const { upsert } = usePresenceStore.getState();
      Object.entries(payload).forEach(([userId, info]) => {
        if (!counts.has(userId)) return;
        upsert(userId, {
          status: normalizePresenceStatus(info?.status),
          lastSeen: info?.lastSeen ?? null,
        });
      });
    },
    handleUpdate: (payload) => {
      if (!payload?.userId || !counts.has(payload.userId)) return;
      const { upsert } = usePresenceStore.getState();
      upsert(payload.userId, {
        status: normalizePresenceStatus(payload.status),
        lastSeen: payload.lastSeen ?? null,
      });
    },
  };

  socketPresenceStates.set(socket, state);
  return state;
};

const ensureListenersAttached = (socket: Socket, state: SocketPresenceState) => {
  if (state.attached) return;
  socket.on('connect', state.handleConnect);
  socket.on('presence.snapshot', state.handleSnapshot);
  socket.on('presence.update', state.handleUpdate);
  state.attached = true;
};

const detachListenersIfIdle = (socket: Socket, state: SocketPresenceState) => {
  if (!state.attached || state.counts.size > 0) return;
  socket.off('connect', state.handleConnect);
  socket.off('presence.snapshot', state.handleSnapshot);
  socket.off('presence.update', state.handleUpdate);
  state.attached = false;
};

export const useActiveChannel = (userIds: string[]) => {
  const { chatSocket } = useSocket();

  const targetIds = useMemo(() => {
    return Array.from(new Set(userIds.filter(Boolean))).sort();
  }, [userIds]);

  const targetKey = useMemo(() => targetIds.join('|'), [targetIds]);

  useEffect(() => {
    if (!chatSocket || targetIds.length === 0) return;

    const state = getOrCreateSocketPresenceState(chatSocket);
    ensureListenersAttached(chatSocket, state);

    const newlySubscribed: string[] = [];
    for (const userId of targetIds) {
      const nextCount = (state.counts.get(userId) ?? 0) + 1;
      state.counts.set(userId, nextCount);
      if (nextCount === 1) {
        newlySubscribed.push(userId);
      }
    }

    if (newlySubscribed.length > 0) {
      chatSocket.emit('presence.subscribe', { userIds: newlySubscribed });
    }

    return () => {
      const unsubscribed: string[] = [];
      for (const userId of targetIds) {
        const currentCount = state.counts.get(userId) ?? 0;
        if (currentCount <= 1) {
          state.counts.delete(userId);
          if (currentCount === 1) {
            unsubscribed.push(userId);
          }
        } else {
          state.counts.set(userId, currentCount - 1);
        }
      }

      if (unsubscribed.length > 0) {
        chatSocket.emit('presence.unsubscribe', { userIds: unsubscribed });
      }

      detachListenersIfIdle(chatSocket, state);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatSocket, targetKey]);
};
