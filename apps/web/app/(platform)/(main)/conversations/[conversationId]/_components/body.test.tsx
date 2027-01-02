import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { MessageDTO } from '@repo/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Body } from './body';

const chat = vi.hoisted(() => ({
  messageKey: ['messages', 'conversation', { limit: 20 }],
  sendKey: ['messages', 'send', 'conversation'],
  handlers: new Map<string, (payload: unknown) => void>(),
  markRead: vi.fn(),
}));

vi.mock('@clerk/nextjs', () => ({ useAuth: () => ({ userId: 'me' }) }));
vi.mock('react-intersection-observer', () => ({ useInView: () => ({ ref: null, inView: false }) }));
vi.mock('@/hooks/use-conversation-id', () => ({
  useConversationId: () => ({ conversationId: 'conversation' }),
}));
vi.mock('@/contexts/mark-read-context', () => ({
  useMarkReadBuffer: () => ({ markRead: chat.markRead }),
}));
vi.mock('@/components/providers/socket-provider', () => {
  const chatSocket = {
    on: (event: string, handler: (payload: unknown) => void) => chat.handlers.set(event, handler),
    off: (event: string) => chat.handlers.delete(event),
  };
  return { useSocket: () => ({ chatSocket }) };
});
vi.mock('@repo/shared', async () => {
  const { useQuery } = await import('@tanstack/react-query');
  return {
    useMessages: () => useQuery({
      queryKey: chat.messageKey,
      queryFn: async () => ({ pages: [] }),
      enabled: false,
    }),
    useDeleteMessage: () => ({ mutate: vi.fn() }),
    mutationKeys: { messages: { sendTo: () => chat.sendKey } },
    queryKeys: { conversations: { detail: () => ['detail'], list: () => ['list'] } },
  };
});
vi.mock('./message-box', () => ({
  MessageBox: ({ data }: { data: MessageDTO }) => (
    <div data-testid="message" data-message-id={data._id}>{data.content}</div>
  ),
}));

function message(id: string, overrides: Partial<MessageDTO> = {}): MessageDTO {
  const now = new Date();
  return {
    _id: id,
    conversationId: 'conversation',
    senderId: 'me',
    content: 'Chào bạn',
    status: 'SENT' as MessageDTO['status'],
    seenBy: [],
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function setup() {
  const client = new QueryClient();
  const optimistic = message('temp:one', { clientStatus: 'sending', clientTempId: 'temp:one' });
  const setMessages = (...data: MessageDTO[]) => {
    client.setQueryData(chat.messageKey, { pages: [{ data }], pageParams: [undefined] });
  };
  let finishSend!: () => void;
  const response = new Promise<void>((resolve) => { finishSend = resolve; });
  const send = client.getMutationCache().build(client, {
    mutationKey: chat.sendKey,
    mutationFn: () => response,
  }).execute(undefined);

  setMessages(optimistic);
  render(<QueryClientProvider client={client}><Body lastSeenMap={new Map()} /></QueryClientProvider>);
  return { setMessages, finishSend, send };
}

describe('conversation messages', () => {
  beforeEach(() => {
    chat.handlers.clear();
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  it('keeps one stable bubble when the socket arrives before the send response', async () => {
    const { setMessages, finishSend, send } = setup();
    const bubble = screen.getByTestId('message');
    const confirmed = message('server-one');

    act(() => chat.handlers.get('message.new')?.(confirmed));
    expect(screen.getAllByTestId('message')).toEqual([bubble]);
    expect(bubble.dataset.messageId).toBe('temp:one');

    // Even if mutation status renders first, keep the echo buffered until the cache updates.
    await act(async () => { finishSend(); await send; });
    expect(screen.getAllByTestId('message')).toEqual([bubble]);

    act(() => setMessages({ ...confirmed, clientTempId: 'temp:one' }));
    await waitFor(() => expect(bubble.dataset.messageId).toBe('server-one'));
    act(() => chat.handlers.get('new_message')?.({ message: confirmed }));
    act(() => setMessages({ ...confirmed, content: 'Chào bạn!' }));
    await screen.findByText('Chào bạn!');
    await waitFor(() => expect(screen.getAllByTestId('message')).toEqual([bubble]));
  });

  it('shows another sender immediately and retains separate same-text messages', async () => {
    const { setMessages, finishSend, send } = setup();
    const confirmed = message('server-one', { clientTempId: 'temp:one' });
    const otherDevice = message('server-two', { createdAt: new Date(confirmed.createdAt.getTime() + 1) });
    const received = message('server-three', {
      senderId: 'friend',
      content: 'Tin mới',
      createdAt: new Date(confirmed.createdAt.getTime() + 2),
    });

    act(() => {
      chat.handlers.get('message.new')?.(otherDevice);
      chat.handlers.get('message.new')?.(received);
    });
    expect(screen.getAllByTestId('message')).toHaveLength(2);
    expect(screen.getByText('Tin mới')).toBeTruthy();

    await act(async () => {
      setMessages(confirmed);
      finishSend();
      await send;
    });
    await waitFor(() => expect(screen.getAllByText('Chào bạn')).toHaveLength(2));
    expect(screen.getAllByTestId('message').map((node) => node.dataset.messageId))
      .toEqual(['server-one', 'server-two', 'server-three']);
  });

  it('deduplicates when both a temp message and its confirmed server message appear in fetched cache', async () => {
    const { setMessages } = setup();
    const temp = message('temp:one', { clientStatus: 'sending', clientTempId: 'temp:one' });
    const confirmed = message('server-one', { clientTempId: 'temp:one' });

    act(() => setMessages(confirmed, temp));
    await waitFor(() => {
      expect(screen.getAllByTestId('message').map((node) => node.dataset.messageId)).toEqual([
        'server-one',
      ]);
    });
  });
});
