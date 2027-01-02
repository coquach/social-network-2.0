'use client';
import { EmojiButton } from '@/components/emoji-button';
import { Button } from '@/components/ui/button';
import { useConversationId } from '@/hooks/use-conversation-id';
import { getErrorMessage, useSendMessage } from '@repo/shared';
import { MediaItem } from '@/lib/types/media';
import { CreateMessageInput, MessageDTO as LocalMessageDTO } from '@repo/shared';
import { MediaType } from '@repo/shared';
import { useChatStore } from '@repo/shared';
import { SendHorizonal, X } from 'lucide-react';
import Image from 'next/image';
import { KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { MdOutlineAttachFile } from 'react-icons/md';
import { toast } from 'sonner';
import { MessageReply } from './message-reply';

const MAX_MEDIA = 5;

export const FormInput = () => {
  const { conversationId } = useConversationId();
  const [content, setContent] = useState('');
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [previews, setPreviews] = useState<
    { file: File; type: MediaType; preview: string }[]
  >([]);

  const previewMapRef = useRef<Map<File, string>>(new Map());

  const { replyTo, setReplyTo } = useChatStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isSendingRef = useRef(false);
  const activeConversationIdRef = useRef(conversationId);
  activeConversationIdRef.current = conversationId;

  // ---- hook gửi tin nhắn (REST) ----
  const { mutateAsync: sendMessageMutate, isPending } = useSendMessage(conversationId);

  // --- AUTO RESIZE TEXTAREA ---
  const autoResize = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 160; // 10rem
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  };

  useEffect(() => {
    if (textareaRef.current) {
      autoResize(textareaRef.current);
    }
  }, []);

  useEffect(() => {
    setContent('');
    setMedia([]);
    setReplyTo(null);
    previewMapRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewMapRef.current.clear();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, [conversationId, setReplyTo]);

  // preview media
  useEffect(() => {
    const map = previewMapRef.current;
    const nextFiles = new Set(media.map((m) => m.file));

    map.forEach((url, file) => {
      if (!nextFiles.has(file)) {
        URL.revokeObjectURL(url);
        map.delete(file);
      }
    });

    const nextPreviews = media.map((item) => {
      const existing = map.get(item.file);
      if (existing) return { ...item, preview: existing };
      const preview = URL.createObjectURL(item.file);
      map.set(item.file, preview);
      return { ...item, preview };
    });

    setPreviews(nextPreviews);
  }, [media]);

  const handleFiles = useCallback((files: FileList | null) => {
    if (!files || files.length === 0) return;

    const mapped: MediaItem[] = [];
    for (const file of Array.from(files)) {
      if (file.type.startsWith('image/')) {
        mapped.push({ file, type: MediaType.IMAGE });
      } else if (file.type.startsWith('video/')) {
        mapped.push({ file, type: MediaType.VIDEO });
      } else {
        toast.error('Chỉ hỗ trợ ảnh và video.');
      }
    }

    setMedia((prev) => {
      const total = prev.length + mapped.length;
      if (total > MAX_MEDIA) {
        toast.error(`Bạn không thể tải nhiều hơn ${MAX_MEDIA} tệp.`);
        return prev;
      }
      return [...prev, ...mapped];
    });

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleSend = async () => {
    if (!conversationId) return;
    if (isPending || isSendingRef.current) return;

    const trimmedContent = content.trim();
    if (!trimmedContent && media.length === 0) return;

    const draftConversationId = conversationId;
    const draftContent = content;
    const draftMedia = media;
    const draftReplyTo = replyTo;

    isSendingRef.current = true;
    // Clear draft immediately so rapid Enter/click cannot send duplicate messages
    setContent('');
    setMedia([]);
    setReplyTo(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    try {
      await sendMessageMutate({
        conversationId: draftConversationId,
        content: trimmedContent,
        replyTo: draftReplyTo?._id,
        uploadFiles: draftMedia,
      });
    } catch (err) {
      toast.error(getErrorMessage(err) || 'Không thể gửi tin nhắn. Vui lòng thử lại.');
      // Only restore draft if still on the same conversation and user has not typed a new message
      if (activeConversationIdRef.current === draftConversationId) {
        setContent((current) => (current.length === 0 ? draftContent : current));
        setMedia((current) => (current.length === 0 ? draftMedia : current));
        if (draftReplyTo && !useChatStore.getState().replyTo) {
          setReplyTo(draftReplyTo);
        }
      }
    } finally {
      isSendingRef.current = false;
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (
        !isPending &&
        !isSendingRef.current &&
        conversationId &&
        (content.trim() || media.length > 0)
      ) {
        void handleSend();
      }
    }
  };

  const handleRemoveMediaAt = (index: number) => {
    setMedia((prev) => prev.filter((_, i) => i !== index));
  };

  const isDisabled =
    !conversationId || (!content.trim() && media.length === 0) || isPending;

 


  return (
    <div className="p-4 bg-white/80 backdrop-blur border-t flex items-end gap-2 w-full dark:bg-slate-950/85 dark:border-slate-800">
      {/* Emoji + đính kèm bên trái */}
      <div className="flex items-end gap-4 relative">
        <EmojiButton
          disabled={!conversationId || isPending}
          onPick={(emoji) => {
            setContent((prev) => {
              const next = prev + emoji;
              if (textareaRef.current) autoResize(textareaRef.current);
              return next;
            });
          }}
        />

        <div className="flex items-center">
          <Button
            variant="ghost"
            aria-label="Đính kèm tệp"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-sky-300 bg-white shadow-sm hover:bg-neutral-100 transition dark:border-sky-700 dark:bg-slate-900 dark:hover:bg-slate-800"
          >
            <MdOutlineAttachFile className="h-4 w-4 text-sky-300" />
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            hidden
            multiple
            onChange={(e) => handleFiles(e.target.files)}
          />
        </div>
      </div>

      {/* Textarea + preview */}
      <div className="flex-1 flex flex-col gap-2">
        {replyTo && (
          <div className="flex items-center gap-2">
            <MessageReply replyTo={replyTo as LocalMessageDTO} />
            <button
              type="button"
              aria-label="Hủy trả lời"
              onClick={() => setReplyTo(null)}
              className="text-gray-400 hover:text-gray-200 hover:bg-neutral-400 rounded-full p-1 dark:hover:bg-white/[0.08] dark:hover:text-foreground"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <textarea
          ref={textareaRef}
          id="message"
          rows={1}
          autoComplete="message"
          placeholder="Nhập tin nhắn..."
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            autoResize(e.target);
          }}
          onKeyDown={handleKeyDown}
          className="overflow-hidden max-h-40 text-black font-light px-4 py-2 border bg-neutral-100 w-full rounded-lg focus:outline-none resize-none dark:text-slate-100 dark:bg-slate-900 dark:border-slate-800 dark:placeholder:text-slate-400"
        />

        {previews.length > 0 && (
          <div className="flex flex-wrap gap-2 rounded-xl bg-neutral-50 px-2 py-2 dark:bg-slate-900">
            {previews.map((item, i) => (
              <div
                key={`${item.preview}-${i}`}
                className="group relative h-20 w-20 overflow-hidden rounded-lg border border-neutral-200 bg-black/5 dark:border-slate-700"
              >
                {item.type === MediaType.IMAGE ? (
                  <Image
                    src={item.preview}
                    alt=""
                    height={80}
                    width={80}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <video
                    src={item.preview}
                    className="h-full w-full object-cover"
                    muted
                  />
                )}

                <Button
                  variant="ghost"
                  onClick={() => handleRemoveMediaAt(i)}
                  className="absolute right-1 top-1 hidden h-6 w-6 items-center justify-center rounded-full bg-black/60 group-hover:flex"
                >
                  <X className="h-3 w-3 text-white" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Nút send bên phải */}
      <Button
        aria-label="Gửi tin nhắn"
        data-testid="conversation-send-btn"
        onClick={handleSend}
        disabled={isDisabled}
        className="p-2 rounded-full bg-sky-500 hover:bg-sky-600 text-white"
      >
        <SendHorizonal size={18} />
      </Button>
    </div>
  );
};
