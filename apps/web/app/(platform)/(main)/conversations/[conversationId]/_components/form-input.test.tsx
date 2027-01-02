import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FormInput } from './form-input';

const mocks = vi.hoisted(() => ({
  conversationId: 'conv-1',
  sendMessageMutate: vi.fn(),
  isPending: false,
  setReplyTo: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    error: mocks.toastError,
  },
}));

vi.mock('@/hooks/use-conversation-id', () => ({
  useConversationId: () => ({ conversationId: mocks.conversationId }),
}));

vi.mock('@/components/emoji-button', () => ({
  EmojiButton: () => null,
}));

vi.mock('@repo/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@repo/shared')>();
  return {
    ...actual,
    useSendMessage: () => ({
      mutateAsync: mocks.sendMessageMutate,
      isPending: mocks.isPending,
    }),
    useChatStore: Object.assign(
      () => ({
        replyTo: null,
        setReplyTo: mocks.setReplyTo,
      }),
      { getState: () => ({ replyTo: null }) },
    ),
  };
});

describe('FormInput duplicate send guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.conversationId = 'conv-1';
    mocks.isPending = false;
  });

  it('ignores Enter while IME composition is active (Vietnamese input)', () => {
    render(<FormInput />);
    const textarea = screen.getByPlaceholderText('Nhập tin nhắn...');

    fireEvent.change(textarea, { target: { value: 'Xin chào' } });
    fireEvent.keyDown(textarea, {
      key: 'Enter',
      isComposing: true,
    });

    expect(mocks.sendMessageMutate).not.toHaveBeenCalled();
  });

  it('sends only once on rapid double Enter/click and clears input immediately', async () => {
    let resolveSend!: () => void;
    mocks.sendMessageMutate.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveSend = resolve;
        }),
    );

    render(<FormInput />);
    const textarea = screen.getByPlaceholderText(
      'Nhập tin nhắn...',
    ) as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: 'Chào bạn' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });
    fireEvent.keyDown(textarea, { key: 'Enter' });

    expect(mocks.sendMessageMutate).toHaveBeenCalledTimes(1);
    expect(textarea.value).toBe('');

    resolveSend();
    await waitFor(() => {
      expect(mocks.sendMessageMutate).toHaveBeenCalledWith({
        conversationId: 'conv-1',
        content: 'Chào bạn',
        replyTo: undefined,
        uploadFiles: [],
      });
    });
  });

  it('restores draft if sending fails', async () => {
    mocks.sendMessageMutate.mockRejectedValueOnce(new Error('network error'));

    render(<FormInput />);
    const textarea = screen.getByPlaceholderText(
      'Nhập tin nhắn...',
    ) as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: 'Tin nhắn lỗi' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });

    await waitFor(() => {
      expect(textarea.value).toBe('Tin nhắn lỗi');
    });
    expect(mocks.toastError).toHaveBeenCalledTimes(1);
  });

  it('does not leak failed draft into a newly opened conversation', async () => {
    let rejectSend!: (err: Error) => void;
    mocks.sendMessageMutate.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectSend = reject;
        }),
    );

    const { rerender } = render(<FormInput />);
    const textarea = screen.getByPlaceholderText(
      'Nhập tin nhắn...',
    ) as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: 'Draft hội thoại A' } });
    fireEvent.keyDown(textarea, { key: 'Enter' });

    // Switch to conversation B before send fails
    mocks.conversationId = 'conv-2';
    rerender(<FormInput />);

    rejectSend(new Error('network error'));
    await waitFor(() => {
      expect(mocks.toastError).toHaveBeenCalledTimes(1);
    });
    expect(textarea.value).toBe('');
  });
});
