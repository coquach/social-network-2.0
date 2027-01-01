/**
 * @vitest-environment jsdom
 */
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useActiveChannel } from '../useActiveChannel';
import { usePresenceStore } from '../../store/usePresenceStore';

const socketState = vi.hoisted(() => ({
  socket: null as any,
}));

vi.mock('../../contexts/socket-context', () => ({
  useSocket: () => ({ chatSocket: socketState.socket, chatConnected: true }),
}));

function createMockSocket() {
  const listeners = new Map<string, Set<(...args: any[]) => void>>();
  return {
    emit: vi.fn(),
    on: vi.fn((event: string, fn: (...args: any[]) => void) => {
      const set = listeners.get(event) ?? new Set();
      set.add(fn);
      listeners.set(event, set);
    }),
    off: vi.fn((event: string, fn: (...args: any[]) => void) => {
      listeners.get(event)?.delete(fn);
    }),
    trigger(event: string, payload?: any) {
      listeners.get(event)?.forEach((fn) => fn(payload));
    },
  };
}

describe('useActiveChannel per-userId ref-counting', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePresenceStore.getState().clear();
    socketState.socket = createMockSocket();
  });

  it('keeps overlapping userId subscribed until all consumers unmount and preserves lastSeen on offline', () => {
    const socket = socketState.socket;

    const first = renderHook(() => useActiveChannel(['u1', 'u2']));
    expect(socket.emit).toHaveBeenCalledWith('presence.subscribe', {
      userIds: ['u1', 'u2'],
    });

    const second = renderHook(() => useActiveChannel(['u1']));
    // u1 already subscribed -> no redundant subscribe call
    expect(socket.emit).toHaveBeenCalledTimes(1);

    // Unmounting second must NOT unsubscribe u1 because first still subscribes to u1
    second.unmount();
    expect(socket.emit).not.toHaveBeenCalledWith(
      'presence.unsubscribe',
      expect.anything(),
    );

    // Offline update keeps lastSeen instead of deleting the entry
    socket.trigger('presence.update', {
      userId: 'u1',
      status: 'OFFLINE',
      lastSeen: '2027-01-01T00:00:00.000Z',
    });
    expect(usePresenceStore.getState().members['u1']).toEqual({
      status: 'offline',
      lastSeen: '2027-01-01T00:00:00.000Z',
    });

    // Reconnect re-subscribes all active userIds
    socket.trigger('connect');
    expect(socket.emit).toHaveBeenLastCalledWith('presence.subscribe', {
      userIds: ['u1', 'u2'],
    });

    // Unmounting first now unsubscribes both u1 and u2
    first.unmount();
    expect(socket.emit).toHaveBeenLastCalledWith('presence.unsubscribe', {
      userIds: ['u1', 'u2'],
    });
  });
});
