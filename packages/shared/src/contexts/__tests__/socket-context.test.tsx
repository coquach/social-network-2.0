/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { SocketProvider, useSocket } from '../socket-context';
import { mutationKeys, queryKeys } from '../../hooks/query-keys';

// Mock socket.io-client
const mockSocketOn = vi.fn();
const mockSocketDisconnect = vi.fn();
vi.mock('socket.io-client', () => {
  return {
    io: vi.fn(() => ({
      on: mockSocketOn,
      off: vi.fn(),
      disconnect: mockSocketDisconnect,
    })),
  };
});

const createWrapper = (queryClient = new QueryClient()) => {
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <SocketProvider url="http://localhost:3000" getToken={async () => 'mock-token'}>
        {children}
      </SocketProvider>
    </QueryClientProvider>
  );
};

describe('SocketContext', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes socket and provides connection state', async () => {
    const { result } = renderHook(() => useSocket(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(mockSocketOn).toHaveBeenCalledWith('connect', expect.any(Function));
    });

    // We can't easily trigger the 'connect' event without more complex mocking,
    await waitFor(() => {
      expect(result.current.chatSocket).toBeTruthy();
    });
  });

  it('does not refetch a conversation from a socket echo while its send is pending', async () => {
    const queryClient = new QueryClient();
    const invalidateQueries = vi.spyOn(queryClient, 'invalidateQueries');
    let finishSend!: () => void;
    const response = new Promise<void>((resolve) => { finishSend = resolve; });
    const send = queryClient.getMutationCache().build(queryClient, {
      mutationKey: mutationKeys.messages.sendTo('sending'),
      mutationFn: () => response,
    }).execute(undefined);
    renderHook(() => useSocket(), { wrapper: createWrapper(queryClient) });
    const handleNew = mockSocketOn.mock.calls.find(([event]) => event === 'message.new')?.[1];
    expect(handleNew).toBeTypeOf('function');

    handleNew({ _id: 'echo', conversationId: 'sending' });
    expect(invalidateQueries).not.toHaveBeenCalledWith({ queryKey: queryKeys.messages.list('sending') });

    handleNew({ message: { _id: 'incoming', conversationId: 'other' } });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: queryKeys.messages.list('other') });

    finishSend();
    await send;
    handleNew({ _id: 'confirmed', conversationId: 'sending' });
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: queryKeys.messages.list('sending') });
  });
});
