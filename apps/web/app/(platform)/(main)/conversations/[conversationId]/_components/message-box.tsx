'use client';

import { MediumAvatar, SmallAvatar } from '@/components/avatar';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  CallType,
  MessageDTO,
  formatMediaBytes,
  isSafeExternalUrl,
  useMediaDownloadUrl,
  type AttachmentDTO,
} from '@repo/shared';
import { useChatStore, type MessageDTO as SharedMessageDTO } from '@repo/shared';
import { useCallActions } from '@/hooks/use-call-actions';
import { useAuth } from '@clerk/nextjs';
import clsx from 'clsx';
import { format, formatDistanceToNowStrict } from 'date-fns';
import { vi } from 'date-fns/locale';
import { Copy, Download, FileText, Info, MoreHorizontal, Pause, Phone, Pin, Play, Reply, Trash2, Video } from 'lucide-react';
import Image from 'next/image';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HiForward } from 'react-icons/hi2';
import { toast } from 'sonner';
import { MessageReply } from './message-reply';
import { useImageViewerModal } from '@/store/use-image-viewer-modal';

const MAX_SEEN_AVATARS = 3;

interface SystemCallMeta {
  callType?: string;
  durationSec?: number;
  endedReason?: string;
  callStatus?: string;
}

function formatCallDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

const AUDIO_FILE_EXT_RE = /\.(m4a|mp3|wav|ogg|oga|aac|opus|flac)$/i;

function isAudioAttachment(att: AttachmentDTO): boolean {
  if (att.mimeType?.toLowerCase().startsWith('audio')) {
    return true;
  }
  const candidates = [att.fileName, att.url].filter(Boolean) as string[];
  return candidates.some((candidate) =>
    AUDIO_FILE_EXT_RE.test(candidate.split(/[?#]/)[0])
  );
}

function AudioMessagePlayer({
  att,
  isOwn,
}: {
  att: AttachmentDTO;
  isOwn: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(att.duration || 0);

  const safeAudioUrl =
    att.url && (isSafeExternalUrl(att.url) || att.url.startsWith('blob:'))
      ? att.url
      : undefined;

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(att.duration || 0);
  }, [safeAudioUrl, att.duration]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      audio?.pause();
    };
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || !safeAudioUrl) return;
    if (isPlaying) {
      audio.pause();
    } else {
      try {
        await audio.play();
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        toast.error('Không thể phát bản ghi âm.');
      }
    }
  };

  const seekTo = (nextTime: number) => {
    const audio = audioRef.current;
    if (!audio || !duration || duration <= 0) return;
    const clamped = Math.min(duration, Math.max(0, nextTime));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  };

  const handleSeekKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!duration || duration <= 0) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      seekTo(currentTime - 5);
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      seekTo(currentTime + 5);
    } else if (e.key === 'Home') {
      e.preventDefault();
      seekTo(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      seekTo(duration);
    }
  };

  const progress =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const timeLabel =
    isPlaying || currentTime > 0
      ? formatCallDuration(currentTime)
      : duration > 0
        ? formatCallDuration(duration)
        : att.size
          ? formatMediaBytes(att.size)
          : '00:00';

  return (
    <div
      className={clsx(
        'flex items-center gap-3 rounded-2xl border px-3 py-2.5 min-w-[230px] max-w-[300px]',
        isOwn
          ? 'border-sky-500 bg-sky-500 text-white'
          : 'border-slate-200 bg-slate-100 text-slate-900'
      )}
    >
      <audio
        ref={audioRef}
        src={safeAudioUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onError={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <button
        type="button"
        disabled={!safeAudioUrl}
        onClick={() => void togglePlay()}
        aria-label={isPlaying ? 'Tạm dừng ghi âm' : 'Phát ghi âm'}
        className={clsx(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
          isOwn
            ? 'bg-white/20 text-white hover:bg-white/30'
            : 'bg-sky-500/15 text-sky-600 hover:bg-sky-500/25'
        )}
      >
        {isPlaying ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="h-4 w-4 fill-current ml-0.5" />
        )}
      </button>

      <div className="flex flex-1 items-center gap-2.5 min-w-0">
        <div
          role="slider"
          aria-label="Tiến độ ghi âm"
          aria-valuemin={0}
          aria-valuemax={Math.max(0, Math.round(duration || 0))}
          aria-valuenow={Math.max(0, Math.round(currentTime || 0))}
          aria-disabled={!(duration > 0)}
          tabIndex={duration > 0 ? 0 : -1}
          onClick={handleSeek}
          onKeyDown={handleSeekKeyDown}
          className={clsx(
            'relative h-1.5 flex-1 cursor-pointer rounded-full',
            isOwn ? 'bg-white/35' : 'bg-slate-300'
          )}
        >
          <div
            className={clsx(
              'h-full rounded-full transition-[width] duration-75',
              isOwn ? 'bg-white' : 'bg-sky-500'
            )}
            style={{ width: `${progress}%` }}
          />
        </div>

        <span
          className={clsx(
            'text-[11px] font-medium tabular-nums shrink-0',
            isOwn ? 'text-sky-50' : 'text-slate-600'
          )}
        >
          {timeLabel}
        </span>
      </div>
    </div>
  );
}

function CallMessageCard({
  message,
  isOwn,
  onStartCall,
}: {
  message: MessageDTO;
  isOwn: boolean;
  onStartCall: (type: CallType) => void;
}) {
  const meta = (message as unknown as { systemMeta?: SystemCallMeta }).systemMeta;
  const isVideo = meta?.callType === 'video' || meta?.callType === 'VIDEO';
  const duration = meta?.durationSec;
  const endedReason = meta?.endedReason;
  const callStatus = meta?.callStatus;

  const isMissed =
    callStatus === 'MISSED' ||
    endedReason === 'MISSED' ||
    endedReason === 'REJECTED';
  const isCancelled = callStatus === 'CANCELLED' || endedReason === 'CANCELLED';

  let statusText: string;
  if (isMissed) {
    statusText = isVideo ? 'Cuộc gọi video nhỡ' : 'Cuộc gọi nhỡ';
  } else if (isCancelled) {
    statusText = isVideo ? 'Cuộc gọi video đã hủy' : 'Cuộc gọi thoại đã hủy';
  } else {
    statusText = isVideo
      ? 'Cuộc gọi video đã kết thúc'
      : 'Cuộc gọi thoại đã kết thúc';
  }

  const durationStr =
    duration && duration > 0 ? formatCallDuration(duration) : null;

  return (
    <div className="flex items-center gap-3 py-0.5 min-w-[210px]">
      <div className="flex-1 min-w-0">
        <div
          className={clsx(
            'text-sm font-semibold leading-snug',
            isOwn ? 'text-white' : 'text-slate-900'
          )}
        >
          {statusText}
        </div>
        {durationStr ? (
          <div
            className={clsx(
              'text-[11px] mt-0.5',
              isOwn ? 'text-white/80' : 'text-slate-500'
            )}
          >
            Thời lượng: {durationStr}
          </div>
        ) : (
          <div
            className={clsx(
              'text-[11px] mt-0.5 opacity-80',
              isOwn ? 'text-white/75' : 'text-slate-500'
            )}
          >
            {isMissed ? 'Nhấn để gọi lại' : 'Nhấn để gọi'}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => onStartCall(isVideo ? CallType.VIDEO : CallType.AUDIO)}
        aria-label={isVideo ? 'Gọi video' : 'Gọi thoại'}
        className={clsx(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition-colors cursor-pointer',
          isOwn
            ? 'bg-white/20 text-white hover:bg-white/30'
            : 'bg-white text-sky-500 shadow-xs hover:bg-slate-200/70 dark:bg-card dark:hover:bg-slate-700'
        )}
      >
        {isVideo ? (
          <Video className="h-4 w-4" />
        ) : (
          <Phone className="h-4 w-4" />
        )}
      </button>
    </div>
  );
}

export const MessageBox = memo(function MessageBox({
  data,
  lastSeenMap,
  isLastMessage,
  onDelete,
}: {
  data: MessageDTO;
  lastSeenMap: Map<string, string>;
  isLastMessage: boolean;
  onDelete: (messageId: string) => void;
}) {
  const { userId } = useAuth();
  const isOwn = data.senderId === userId;

  const container = clsx(
    'flex w-full px-3 py-2 gap-2 items-end',
    isOwn && 'flex-row-reverse'
  );

  const [openAlert, setOpenAlert] = useState(false);
  const { setReplyTo } = useChatStore();

  const handleReply = useCallback(() => setReplyTo(data as unknown as SharedMessageDTO), [data, setReplyTo]);
  const handleDeleteClick = useCallback(() => setOpenAlert(true), []);

  const { mutateAsync: requestDownloadUrl, isPending: isDownloading } =
    useMediaDownloadUrl();

  const handleDownloadAttachment = useCallback(
    async (att: AttachmentDTO) => {
      if (isDownloading) return;

      const needsSignedUrl =
        Boolean(att.publicId) && !att.publicId!.startsWith('temp-attach-');

      // Open placeholder tab synchronously inside the click gesture to avoid popup blockers.
      // Note: Do NOT pass 'noopener' in windowFeatures or browsers return `null` and orphan the tab;
      // instead sever `opener` immediately on the returned WindowProxy.
      const pendingWindow = needsSignedUrl ? window.open('', '_blank') : null;
      if (pendingWindow) {
        pendingWindow.opener = null;
      }

      try {
        let targetUrl = att.url;

        if (needsSignedUrl && att.publicId) {
          const { downloadUrl } = await requestDownloadUrl({
            publicId: att.publicId,
            conversationId: data.conversationId,
          });
          targetUrl = downloadUrl;
        }

        if (!isSafeExternalUrl(targetUrl)) {
          pendingWindow?.close();
          toast.error('Đường dẫn tải tệp không hợp lệ.');
          return;
        }

        if (pendingWindow) {
          pendingWindow.location.replace(targetUrl);
        } else {
          window.open(targetUrl, '_blank', 'noopener,noreferrer');
        }
      } catch (error) {
        pendingWindow?.close();
        console.error('Failed to get attachment download URL:', error);
        toast.error('Không thể tải tệp. Vui lòng thử lại.');
      }
    },
    [data.conversationId, isDownloading, requestDownloadUrl]
  );

  const handleCopy = useCallback(async () => {
    const text = data.content || '';
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      toast.success('Đã sao chép nội dung tin nhắn');
    } catch (error) {
      toast.error('Không thể sao chép nội dung tin nhắn');
      console.error(error);
    }
  }, [data.content]);

  const seenAvatars = useMemo(() => {
    return Array.from(lastSeenMap.entries())
      .filter(
        ([uid, lastMsgId]) => uid !== data.senderId && lastMsgId === data._id
      )
      .map(([uid]) => uid);
  }, [lastSeenMap, data._id, data.senderId]);

  const seenPreview = useMemo(
    () => seenAvatars.slice(0, MAX_SEEN_AVATARS),
    [seenAvatars]
  );
  const seenOverflow = Math.max(0, seenAvatars.length - MAX_SEEN_AVATARS);

  const sentAgoText = useMemo(() => {
    const created = new Date(data.createdAt);
    return formatDistanceToNowStrict(created, {
      locale: vi,
      addSuffix: true,
    });
  }, [data.createdAt]);

  const sentStatusText = useMemo(() => {
    if (data.clientStatus === 'sending') return 'Đang gửi...';
    const created = new Date(data.createdAt);
    const diffMs = Date.now() - created.getTime();
    if (diffMs >= 60_000) {
      return 'Đã gửi ' + sentAgoText;
    }
    return 'Đã gửi';
  }, [data.clientStatus, data.createdAt, sentAgoText]);

  const showSentStatus =
    isOwn &&
    !data.isDeleted &&
    isLastMessage &&
    (data.clientStatus === 'sending' || seenAvatars.length === 0);

  const sentStatusClass = 'text-xs text-gray-400';

  const timeText = useMemo(() => {
    return format(new Date(data.createdAt), 'p', { locale: vi });
  }, [data.createdAt]);


  const { onOpen: openImageViewer } = useImageViewerModal();
  const { startCall } = useCallActions();
  const attachments = data.attachments ?? [];
  const isSystemCall =
    (data as unknown as { messageType?: string }).messageType === 'system_call';
  return (
    <div className={clsx(container, 'group')}>
      <MediumAvatar userId={data.senderId} hasBorder />

      <div
        id={data._id}
        data-testid="message-item"
        data-own={isOwn ? 'true' : 'false'}
        className="relative flex-1 flex flex-col items-start"
      >
        {!data.isDeleted && (
          <div
            className={clsx(
              'absolute -top-4 flex items-center gap-1 opacity-0 transition-opacity pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto',
              isOwn ? 'right-0' : 'left-0'
            )}
          >
            <button
              type="button"
              aria-label="Trả lời tin nhắn"
              data-testid="message-reply-btn"
              onClick={(e) => {
                e.stopPropagation();
                handleReply();
              }}
              className="h-7 w-7 flex items-center justify-center rounded-full bg-white/90 shadow-sm border border-gray-200 hover:bg-sky-50"
            >
              <Reply className="h-3.5 w-3.5 text-sky-500" />
            </button>

            {isOwn && (
              <button
                type="button"
                aria-label="Xóa tin nhắn"
                data-testid="message-delete-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDeleteClick();
                }}
                className="h-7 w-7 flex items-center justify-center rounded-full bg-white/90 shadow-sm border border-gray-200 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5 text-red-500" />
              </button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Tuỳ chọn tin nhắn"
                  onClick={(e) => e.stopPropagation()}
                  className={clsx(
                    'h-7 w-7 flex items-center justify-center rounded-full border border-gray-200/70 dark:border-border',
                    'bg-white/80 backdrop-blur hover:bg-gray-50 hover:border-gray-300 dark:bg-card dark:hover:bg-slate-700 dark:hover:border-slate-600',
                    'shadow-sm transition-all'
                  )}
                >
                  <MoreHorizontal className="h-4 w-4 text-gray-500" />
                </button>
              </DropdownMenuTrigger>

              <DropdownMenuContent
                align="end"
                side="top"
                className="w-44 rounded-xl border border-slate-200/70 bg-white/95 backdrop-blur shadow-lg shadow-slate-900/5 p-1 text-xs"
              >
                <DropdownMenuItem
                  className="flex items-center gap-2 px-2 py-1.5 cursor-pointer"
                  onClick={handleCopy}
                  disabled={!data.content}
                >
                  <Copy className="h-3.5 w-3.5 text-slate-500" />
                  <span>Sao chép nội dung</span>
                </DropdownMenuItem>

                <DropdownMenuItem
                  disabled
                  className="flex items-center gap-2 px-2 py-1.5 opacity-60"
                >
                  <HiForward className="h-3.5 w-3.5 text-slate-400" />
                  <span>Chuyển tiếp (soon)</span>
                </DropdownMenuItem>

                <DropdownMenuItem
                  disabled
                  className="flex items-center gap-2 px-2 py-1.5 opacity-60"
                >
                  <Pin className="h-3.5 w-3.5 text-slate-400" />
                  <span>Ghim tin (soon)</span>
                </DropdownMenuItem>

                <DropdownMenuSeparator className="my-1" />

                <DropdownMenuItem
                  disabled
                  className="flex items-center gap-2 px-2 py-1.5 opacity-70"
                >
                  <Info className="h-3.5 w-3.5 text-slate-400" />
                  <span>Thông tin tin nhắn</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}

        <div
          className={clsx(
            'flex flex-col gap-1',
            isOwn ? 'items-end self-end' : 'items-start self-start',
            'max-w-[80%]'
          )}
        >
          <div className="text-[11px] text-gray-400 mt-0.5">{timeText}</div>

          {data.replyTo && <MessageReply replyTo={data.replyTo} />}

          {data.isDeleted ? (
            <div className="italic text-sm text-gray-400">
              Tin nhắn đã bị xoá.
            </div>
          ) : (
            <>
              {attachments.length > 0 && (
                <div
                  className={clsx(
                    'grid gap-1.5',
                    attachments.length === 1
                      ? 'grid-cols-1'
                      : 'grid-cols-2'
                  )}
                >
                  {attachments.map((att, i) => {
                    const attKey = `${data.clientTempId ?? data._id}-att-${i}`;

                    if (att.mimeType?.startsWith('image')) {
                      return (
                        <div
                          key={attKey}
                          className={clsx(
                            'overflow-hidden rounded-lg border bg-black/5',
                            attachments.length === 1
                              ? 'max-w-[360px]'
                              : 'max-w-[220px]'
                          )}
                        >
                          {att.url ? (
                            <button
                              type="button"
                              onClick={() => openImageViewer(att.url, att.fileName)}
                              className="block w-full cursor-zoom-in"
                              aria-label="Xem ảnh"
                            >
                              <Image
                                src={att.url}
                                alt={att.fileName || ''}
                                width={360}
                                height={360}
                                loading="lazy"
                                className={clsx(
                                  'w-full object-cover',
                                  attachments.length === 1 ? 'h-64' : 'h-36'
                                )}
                              />
                            </button>
                          ) : (
                            <div
                              className={clsx(
                                'flex items-center justify-center bg-gray-100 text-xs text-gray-500',
                                attachments.length === 1 ? 'h-64 w-64' : 'h-36 w-36'
                              )}
                            >
                              Đang tải ảnh...
                            </div>
                          )}
                        </div>
                      );
                    }

                    if (isAudioAttachment(att)) {
                      return (
                        <AudioMessagePlayer key={attKey} att={att} isOwn={isOwn} />
                      );
                    }

                    if (att.mimeType?.startsWith('video')) {
                      return (
                        <video
                          key={attKey}
                          src={att.url}
                          poster={att.thumbnailUrl}
                          controls
                          className={clsx(
                            'rounded-lg border bg-black/5 object-cover',
                            attachments.length === 1
                              ? 'h-64 max-w-[360px]'
                              : 'h-36 max-w-[220px]'
                          )}
                        />
                      );
                    }

                    return (
                      <button
                        key={attKey}
                        type="button"
                        disabled={isDownloading}
                        title={att.fileName || 'Tệp đính kèm'}
                        onClick={() => handleDownloadAttachment(att)}
                        className={clsx(
                          'flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer min-w-[220px] max-w-[320px]',
                          isOwn
                            ? 'border-sky-500 bg-sky-500 text-white hover:bg-sky-600'
                            : 'border-slate-200 bg-slate-100 text-slate-900 hover:bg-slate-200/70 dark:bg-muted dark:border-border dark:text-foreground dark:hover:bg-slate-700'
                        )}
                      >
                        <div
                          className={clsx(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                            isOwn ? 'bg-white/20 text-white' : 'bg-white text-sky-600'
                          )}
                        >
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold">
                            {att.fileName || 'Tệp đính kèm'}
                          </div>
                          {att.size ? (
                            <div
                              className={clsx(
                                'mt-0.5 text-[11px]',
                                isOwn ? 'text-sky-100' : 'text-slate-500'
                              )}
                            >
                              {formatMediaBytes(att.size)}
                            </div>
                          ) : null}
                        </div>
                        <div
                          className={clsx(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                            isOwn
                              ? 'bg-white/15 text-white'
                              : 'bg-white text-slate-600 border border-slate-200/70'
                          )}
                        >
                          <Download className="h-4 w-4" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {isSystemCall && (
                <div
                  className={clsx(
                    'rounded-2xl px-3 py-2 max-w-full',
                    isOwn
                      ? 'bg-sky-500 text-white'
                      : 'bg-slate-100 text-slate-900'
                  )}
                >
                  <CallMessageCard
                    message={data}
                    isOwn={isOwn}
                    onStartCall={async (type) => {
                      const res = await startCall(data.conversationId, type);
                      if (!res.ok) {
                        toast.error(res.message);
                      }
                    }}
                  />
                </div>
              )}

              {data.content && !isSystemCall && (
                <div
                  className={clsx(
                    'text-sm inline-block overflow-hidden py-2 px-3 whitespace-pre-line break-all',
                    'max-w-full rounded-2xl',
                    isOwn
                      ? 'bg-sky-500 text-white'
                      : 'bg-gray-100 text-gray-900'
                  )}
                >
                  {data.content}
                </div>
              )}
            </>
          )}
        </div>

        {isOwn && !data.isDeleted && (
          <div className="mt-1 self-end flex items-center gap-2">
            {seenAvatars.length > 0 ? (
              <div className="flex items-center gap-1">
                {seenPreview.map((uid) => (
                  <SmallAvatar key={uid} userId={uid} hasBorder />
                ))}
                {seenOverflow > 0 && (
                  <span className="text-[10px] text-gray-500">
                    +{seenOverflow}
                  </span>
                )}
              </div>
            ) : showSentStatus ? (
              <div className={sentStatusClass}>{sentStatusText}</div>
            ) : null}
          </div>
        )}
      </div>

      <AlertDialog open={openAlert} onOpenChange={setOpenAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-rose-600">
              Xác nhận xóa
            </AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc chắn muốn xóa tin nhắn này?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={() => onDelete(data._id)}
            >
              Xóa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
});

MessageBox.displayName = 'MessageBox';
