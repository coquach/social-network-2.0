'use client';

import { useAuth } from '@clerk/nextjs';
import {
  useAssistantStore,
  useCreateConversation,
} from '@repo/shared';
import { AlertTriangle, HeartHandshake, MessageCircle, Phone, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import React from 'react';
import { toast } from 'sonner';

interface PostSupportBannerProps {
  postId: string;
  authorId: string;
}

export function PostSupportBanner({ postId, authorId }: PostSupportBannerProps) {
  const { userId } = useAuth();
  const router = useRouter();
  const openWithProactiveContext = useAssistantStore(
    (s) => s.openWithProactiveContext,
  );
  const { mutateAsync: createConversation, isPending } =
    useCreateConversation();

  const isAuthor = Boolean(userId && userId === authorId);

  const handleOpenAssistant = () => {
    openWithProactiveContext({
      interventionId: `post-support-${postId}`,
      promptContext:
        'Người dùng vừa đăng một bài viết có dấu hiệu cần hỗ trợ tâm lý. Hãy lắng nghe nhẹ nhàng, đồng cảm và hỗ trợ họ an toàn.',
    });
  };

  const handleMessageAuthor = async () => {
    if (!authorId || isPending) return;
    try {
      const conversation = await createConversation({
        isGroup: false,
        participants: [authorId],
      });
      router.push(`/conversations/${conversation._id}`);
    } catch (error) {
      console.error('[PostSupportBanner] Failed to open chat:', error);
      toast.error('Không thể mở cuộc trò chuyện lúc này.');
    }
  };

  return (
    <div className="my-2 overflow-hidden rounded-xl border border-indigo-200/80 bg-gradient-to-r from-sky-50 via-indigo-50/80 to-purple-50/80 p-3.5 text-slate-800 dark:border-indigo-900/60 dark:from-sky-950/40 dark:via-indigo-950/40 dark:to-purple-950/40 dark:text-slate-100">
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
          <HeartHandshake className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          {isAuthor ? (
            <>
              <p className="text-xs leading-5 text-slate-700 dark:text-slate-200">
                Bạn không đơn độc. Nếu đang cảm thấy áp lực hay mệt mỏi, hãy thử
                chia sẻ cùng Trợ lý AI hoặc liên hệ tổng đài hỗ trợ miễn phí.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenAssistant}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Trò chuyện cùng Trợ lý AI
                </button>
                <a
                  href="tel:111"
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-white dark:border-indigo-800 dark:bg-slate-900/60 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
                >
                  <Phone className="h-3 w-3" />
                  111
                </a>
                <a
                  href="tel:1900599830"
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white/80 px-2.5 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-white dark:border-indigo-800 dark:bg-slate-900/60 dark:text-indigo-300 dark:hover:bg-indigo-500/15"
                >
                  <Phone className="h-3 w-3" />
                  1900 599 830
                </a>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs leading-5 text-slate-700 dark:text-slate-200">
                Bạn của bạn có thể đang gặp khó khăn. Một lời hỏi thăm lúc này
                có thể mang lại rất nhiều động viên.
              </p>
              <button
                type="button"
                disabled={isPending}
                onClick={() => void handleMessageAuthor()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700 disabled:opacity-60"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                {isPending ? 'Đang mở...' : 'Nhắn tin hỏi thăm'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface PostWarningNoticeProps {
  authorId: string;
  hasWarning?: boolean;
  warningReason?: string;
  needsMentalSupport?: boolean;
  moderationAction?: string;
}

export function PostWarningNotice({
  authorId,
  hasWarning,
  warningReason,
  needsMentalSupport,
  moderationAction,
}: PostWarningNoticeProps) {
  const { userId } = useAuth();

  const shouldShowWarning = Boolean(
    (moderationAction === 'ALLOW_WITH_WARNING' || hasWarning) &&
      !needsMentalSupport &&
      moderationAction !== 'ALLOW_WITH_SUPPORT',
  );

  if (!shouldShowWarning) {
    return null;
  }

  const isAuthor = Boolean(userId && userId === authorId);

  if (isAuthor) {
    return (
      <div className="my-2 flex items-start gap-2 overflow-hidden rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p className="leading-5">
          <span className="font-semibold">Lưu ý quy chuẩn:</span>{' '}
          {warningReason?.trim() || 'Nội dung có thể chứa ngôn từ cần lưu ý.'}
        </p>
      </div>
    );
  }

  return (
    <div className="my-2 flex items-center gap-2 overflow-hidden rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <p className="font-medium leading-5">Có ngôn từ nhạy cảm</p>
    </div>
  );
}
