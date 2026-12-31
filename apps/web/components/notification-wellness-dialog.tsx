'use client';

import * as React from 'react';
import Image from 'next/image';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  HeartHandshake,
  Image as ImageIcon,
  Layers,
  MessageCircleHeart,
  Music2,
  Phone,
  ShieldAlert,
  Sparkles,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  type NotificationDTO,
  extractProactiveCheckinContext,
  useAssistantStore,
} from '@repo/shared';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { resolveNotificationDisplay } from '@/lib/notification-display';
import { cn } from '@/lib/utils';

interface NotificationWellnessDialogProps {
  notif: NotificationDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ParsedHotline {
  organizationName: string;
  hotlineNumber: string;
  operatingHours?: string;
  description?: string;
  websiteUrl?: string;
  is247?: boolean;
  isPrimary?: boolean;
}

interface ParsedResource {
  title: string;
  description?: string;
  mediaType?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  sourceOrganization?: string;
  referenceUrl?: string;
}

interface ParsedMusic {
  title: string;
  artist?: string;
  url?: string;
  duration?: string;
}

const RISK_META: Record<
  string,
  { label: string; badgeClass: string; subtitle: string }
> = {
  CRISIS: {
    label: 'Cần hỗ trợ khẩn cấp',
    badgeClass: 'border-rose-200 bg-rose-100 text-rose-700',
    subtitle:
      'Bạn không phải đối mặt một mình. Hãy liên hệ ngay người thân hoặc đường dây nóng bên dưới để được lắng nghe.',
  },
  HIGH_RISK: {
    label: 'Cần được quan tâm',
    badgeClass: 'border-orange-200 bg-orange-100 text-orange-800',
    subtitle:
      'Sentimeta nhận thấy bạn đang trải qua nhiều áp lực. Dưới đây là những hỗ trợ phù hợp dành riêng cho bạn.',
  },
  MODERATE_RISK: {
    label: 'Hỗ trợ cảm xúc',
    badgeClass: 'border-amber-200 bg-amber-100 text-amber-800',
    subtitle:
      'Hãy dành vài phút chậm lại và thử một bài tập nhỏ để cân bằng cảm xúc nhé.',
  },
  MILD_STRESS: {
    label: 'Chăm sóc tinh thần',
    badgeClass: 'border-teal-200 bg-teal-100 text-teal-800',
    subtitle:
      'Một chút nghỉ ngơi và thư giãn nhẹ nhàng có thể giúp bạn thấy dễ chịu hơn.',
  },
};

const MEDIA_TYPE_META: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  INFOGRAPHIC: { label: 'Infographic', icon: Layers },
  PDF_DOCUMENT: { label: 'Tài liệu PDF', icon: FileText },
  IMAGE: { label: 'Hình ảnh', icon: ImageIcon },
  VIDEO: { label: 'Video hướng dẫn', icon: Video },
  AUDIO: { label: 'Audio thư giãn', icon: Headphones },
  EXTERNAL_LINK: { label: 'Bài viết tham khảo', icon: Globe },
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : undefined;

const safeHttpUrl = (value: unknown): string | undefined => {
  const str = asString(value);
  if (!str) return undefined;
  return str.startsWith('https://') || str.startsWith('http://')
    ? str
    : undefined;
};

function parseHotline(raw: unknown): ParsedHotline | null {
  const obj = asRecord(raw);
  if (!obj) return null;

  const hotlineNumber =
    asString(obj.hotlineNumber) ||
    asString(obj.phone) ||
    asString(obj.number);
  const organizationName =
    asString(obj.organizationName) ||
    asString(obj.name) ||
    asString(obj.title);

  if (!hotlineNumber || !organizationName) return null;

  const config = asRecord(obj.operatingHoursConfig);
  const is247 =
    typeof obj.is247 === 'boolean'
      ? obj.is247
      : typeof config?.is247 === 'boolean'
        ? config.is247
        : undefined;

  const operatingHours =
    asString(obj.operatingHours) ||
    asString(config?.displayNote) ||
    (is247 ? 'Trực 24/7' : undefined);

  return {
    organizationName,
    hotlineNumber,
    operatingHours,
    description: asString(obj.description),
    websiteUrl: safeHttpUrl(obj.websiteUrl),
    is247,
    isPrimary: Boolean(obj.isPrimary),
  };
}

function parseHotlines(meta: Record<string, unknown>): {
  primary: ParsedHotline | null;
  secondary: ParsedHotline[];
} {
  const hotlineInfo = asRecord(meta.hotlineInfo);
  if (!hotlineInfo) return { primary: null, secondary: [] };

  const primary = parseHotline(hotlineInfo.primaryHotline);
  const rawSecondary = Array.isArray(hotlineInfo.secondaryHotlines)
    ? hotlineInfo.secondaryHotlines
    : [];
  const secondary = rawSecondary
    .map(parseHotline)
    .filter((item): item is ParsedHotline => item !== null);

  return { primary, secondary };
}

function parseResource(meta: Record<string, unknown>): ParsedResource | null {
  const obj = asRecord(meta.resource);
  if (!obj) return null;

  const title = asString(obj.title);
  if (!title) return null;

  return {
    title,
    description: asString(obj.description),
    mediaType: asString(obj.mediaType)?.toUpperCase(),
    mediaUrl: safeHttpUrl(obj.mediaUrl),
    thumbnailUrl: safeHttpUrl(obj.thumbnailUrl),
    sourceOrganization: asString(obj.sourceOrganization),
    referenceUrl: safeHttpUrl(obj.referenceUrl),
  };
}

function parseMusicSuggestions(meta: Record<string, unknown>): ParsedMusic[] {
  if (!Array.isArray(meta.musicSuggestions)) return [];

  const result: ParsedMusic[] = [];
  for (const item of meta.musicSuggestions) {
    if (typeof item === 'string' && item.trim()) {
      result.push({ title: item.trim() });
      continue;
    }
    const obj = asRecord(item);
    if (!obj) continue;
    const title = asString(obj.title) || asString(obj.name);
    if (!title) continue;
    result.push({
      title,
      artist: asString(obj.artist) || asString(obj.author),
      url: safeHttpUrl(obj.url) || safeHttpUrl(obj.audioUrl),
      duration:
        typeof obj.duration === 'string'
          ? obj.duration
          : typeof obj.duration === 'number' && Number.isFinite(obj.duration)
            ? `${Math.floor(obj.duration / 60)}:${String(Math.round(obj.duration % 60)).padStart(2, '0')}`
            : undefined,
    });
  }
  return result;
}

export const NotificationWellnessDialog = ({
  notif,
  open,
  onOpenChange,
}: NotificationWellnessDialogProps) => {
  const openWithProactiveContext = useAssistantStore(
    (s) => s.openWithProactiveContext,
  );
  const [copiedPhone, setCopiedPhone] = React.useState<string | null>(null);

  if (!notif) return null;

  const display = resolveNotificationDisplay(notif);
  const meta = display.metadata;
  const riskLevel =
    (asString(meta.riskLevel)?.toUpperCase() as string | undefined) ||
    'MILD_STRESS';
  const isCrisis = riskLevel === 'CRISIS' || display.isCrisis;
  const riskMeta = RISK_META[riskLevel] ?? RISK_META.MILD_STRESS;

  const { primary: primaryHotline, secondary: secondaryHotlines } =
    parseHotlines(meta);
  const resource = parseResource(meta);
  const musicSuggestions = parseMusicSuggestions(meta);
  const hasHotlines = Boolean(primaryHotline || secondaryHotlines.length > 0);
  const proactiveCtx = extractProactiveCheckinContext(notif);

  const mediaTypeMeta = resource?.mediaType
    ? MEDIA_TYPE_META[resource.mediaType]
    : undefined;
  const MediaTypeIcon = mediaTypeMeta?.icon ?? FileText;
  const isImageBasedResource =
    resource?.mediaType === 'IMAGE' || resource?.mediaType === 'INFOGRAPHIC';
  const previewImageUrl = isImageBasedResource
    ? resource?.mediaUrl || resource?.thumbnailUrl
    : resource?.thumbnailUrl;

  const handleCopyPhone = (number: string) => {
    void navigator.clipboard.writeText(number);
    setCopiedPhone(number);
    toast.success(`Đã sao chép số: ${number}`);
    setTimeout(() => setCopiedPhone(null), 1800);
  };

  const handleOpenChatbot = () => {
    onOpenChange(false);
    if (proactiveCtx) {
      openWithProactiveContext(proactiveCtx);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'flex max-h-[90vh] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden rounded-2xl bg-white p-0 shadow-2xl',
          previewImageUrl ? 'sm:max-w-4xl' : 'sm:max-w-2xl',
          isCrisis ? 'border-rose-200' : 'border-teal-100',
        )}
      >
        {/* FIXED HEADER */}
        <div
          className={cn(
            'shrink-0 border-b px-6 py-4 pr-12',
            isCrisis
              ? 'border-rose-100 bg-linear-to-r from-rose-50 via-amber-50/40 to-white'
              : 'border-teal-100 bg-linear-to-r from-teal-50 via-sky-50/50 to-white',
          )}
        >
          <DialogHeader className="space-y-1.5 border-0 bg-transparent p-0 text-left">
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border shadow-2xs',
                  isCrisis
                    ? 'border-rose-200 bg-rose-100 text-rose-600'
                    : 'border-teal-200 bg-teal-100 text-teal-700',
                )}
              >
                {isCrisis ? (
                  <ShieldAlert className="h-5 w-5" />
                ) : (
                  <HeartHandshake className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                    {display.displayTitle}
                  </DialogTitle>
                  <Badge
                    variant="outline"
                    className={cn(
                      'text-[10px] font-semibold',
                      riskMeta.badgeClass,
                    )}
                  >
                    {riskMeta.label}
                  </Badge>
                </div>
                <DialogDescription className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span>{display.relativeTime}</span>
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        {/* SCROLLABLE BODY */}
        <div className="min-w-0 flex-1 space-y-4 overflow-x-hidden overflow-y-auto px-6 py-5 text-sm">
          {/* EMPATHETIC MESSAGE */}
          <div
            className={cn(
              'rounded-2xl border px-4 py-3.5',
              isCrisis
                ? 'border-rose-200/80 bg-rose-50/70'
                : 'border-teal-100 bg-teal-50/60',
            )}
          >
            {display.displayMessage ? (
              <p className="text-sm leading-relaxed font-medium whitespace-pre-line text-slate-800">
                {display.displayMessage}
              </p>
            ) : null}
            <p
              className={cn(
                'text-xs leading-relaxed',
                display.displayMessage ? 'mt-1.5' : '',
                isCrisis ? 'text-rose-700' : 'text-teal-800',
              )}
            >
              {riskMeta.subtitle}
            </p>
          </div>

          {/* CRISIS HOTLINES */}
          {hasHotlines && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-800 uppercase">
                <Phone
                  className={cn(
                    'h-3.5 w-3.5',
                    isCrisis ? 'text-rose-600' : 'text-sky-600',
                  )}
                />
                <span>Đường dây nóng hỗ trợ</span>
              </div>

              {primaryHotline && (
                <div
                  className={cn(
                    'rounded-2xl border p-4 shadow-2xs',
                    isCrisis
                      ? 'border-rose-200 bg-white ring-1 ring-rose-100'
                      : 'border-sky-200 bg-sky-50/40',
                  )}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900">
                          {primaryHotline.organizationName}
                        </span>
                        <Badge className="border-amber-200 bg-amber-100 text-[10px] font-semibold text-amber-800">
                          Ưu tiên
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        {primaryHotline.operatingHours && (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 text-slate-400" />
                            {primaryHotline.operatingHours}
                          </span>
                        )}
                        {primaryHotline.websiteUrl && (
                          <a
                            href={primaryHotline.websiteUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-sky-600 hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Trang chủ
                          </a>
                        )}
                      </div>
                      {primaryHotline.description && (
                        <p className="text-xs leading-relaxed text-slate-600">
                          {primaryHotline.description}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        asChild
                        size="sm"
                        className={cn(
                          'h-9 rounded-xl px-3.5 font-mono text-xs font-bold text-white shadow-sm',
                          isCrisis
                            ? 'bg-rose-600 hover:bg-rose-700'
                            : 'bg-sky-600 hover:bg-sky-700',
                        )}
                      >
                        <a
                          href={`tel:${primaryHotline.hotlineNumber.replace(/\s+/g, '')}`}
                        >
                          <Phone className="mr-1.5 h-3.5 w-3.5" />
                          {primaryHotline.hotlineNumber}
                        </a>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() =>
                          handleCopyPhone(primaryHotline.hotlineNumber)
                        }
                        title="Sao chép số"
                        className="h-9 w-9 rounded-xl border-slate-200"
                      >
                        {copiedPhone === primaryHotline.hotlineNumber ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Copy className="h-4 w-4 text-slate-500" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {secondaryHotlines.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {secondaryHotlines.map((line, idx) => (
                    <div
                      key={`${line.hotlineNumber}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {line.organizationName}
                        </p>
                        {line.operatingHours && (
                          <p className="truncate text-[11px] text-slate-500">
                            {line.operatingHours}
                          </p>
                        )}
                      </div>
                      <a
                        href={`tel:${line.hotlineNumber.replace(/\s+/g, '')}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 font-mono text-[11px] font-bold text-sky-700 transition hover:bg-sky-50"
                      >
                        <Phone className="h-3 w-3" />
                        {line.hotlineNumber}
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* INTERVENTION RESOURCE */}
          {resource && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-800 uppercase">
                <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                <span>Bài tập / Tài liệu gợi ý cho bạn</span>
              </div>

              <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs md:flex-row">
                {previewImageUrl ? (
                  <a
                    href={previewImageUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Nhấn để xem ảnh kích thước đầy đủ"
                    className="group relative flex shrink-0 items-center justify-center border-b border-slate-100 bg-slate-50 p-2 md:w-[55%] md:border-r md:border-b-0"
                  >
                    <Image
                      src={previewImageUrl}
                      alt={resource.title}
                      width={800}
                      height={1000}
                      unoptimized
                      sizes="(max-width: 768px) 100vw, 480px"
                      className="h-auto max-h-[62vh] w-full rounded-lg object-contain transition duration-200 group-hover:scale-[1.01]"
                    />
                    <span className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-lg bg-slate-900/70 px-2 py-1 text-[10px] font-medium text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100">
                      <ExternalLink className="h-3 w-3" />
                      Phóng to
                    </span>
                  </a>
                ) : (
                  <div className="flex min-h-[140px] shrink-0 flex-col items-center justify-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-6 text-slate-500 md:w-48 md:border-r md:border-b-0">
                    <MediaTypeIcon className="h-9 w-9 text-teal-600/80" />
                    <span className="text-center text-xs font-semibold text-slate-600">
                      {mediaTypeMeta?.label ?? 'Tài liệu hỗ trợ'}
                    </span>
                  </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 p-5">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {mediaTypeMeta && (
                        <Badge
                          variant="outline"
                          className="border-sky-200 bg-sky-50 text-[10px] font-semibold text-sky-700"
                        >
                          <MediaTypeIcon className="mr-1 h-3 w-3" />
                          {mediaTypeMeta.label}
                        </Badge>
                      )}
                      {resource.sourceOrganization && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                          {resource.sourceOrganization}
                        </span>
                      )}
                    </div>

                    <div>
                      <h4 className="text-base font-bold leading-snug text-slate-900">
                        {resource.title}
                      </h4>
                      {resource.description && (
                        <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                          {resource.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {(resource.mediaUrl || resource.referenceUrl) && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                      {resource.mediaUrl && (
                        <Button
                          asChild
                          size="sm"
                          className="h-9 rounded-xl bg-teal-600 px-3.5 text-xs font-semibold text-white hover:bg-teal-700"
                        >
                          <a
                            href={resource.mediaUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
                            Mở tài liệu
                          </a>
                        </Button>
                      )}
                      {resource.referenceUrl && (
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="h-9 rounded-xl border-slate-200 px-3.5 text-xs font-medium text-slate-700"
                        >
                          <a
                            href={resource.referenceUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <Globe className="mr-1.5 h-3.5 w-3.5 text-slate-400" />
                            Nguồn tham chiếu
                          </a>
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* MUSIC SUGGESTIONS */}
          {musicSuggestions.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-800 uppercase">
                <Music2 className="h-3.5 w-3.5 text-indigo-600" />
                <span>Gợi ý âm nhạc thư giãn</span>
              </div>

              <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-slate-50/50">
                {musicSuggestions.map((track, idx) => (
                  <div
                    key={`${track.title}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
                        <Headphones className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {track.title}
                        </p>
                        {(track.artist || track.duration) && (
                          <p className="truncate text-[11px] text-slate-500">
                            {[track.artist, track.duration]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        )}
                      </div>
                    </div>

                    {track.url && (
                      <a
                        href={track.url}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-50"
                      >
                        Nghe
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* FIXED FOOTER */}
        <div className="shrink-0 border-t border-slate-100 bg-slate-50/80 px-6 py-3.5">
          <DialogFooter className="flex-col-reverse gap-2 border-0 bg-transparent p-0 sm:flex-row sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl border-slate-200 bg-white text-xs"
            >
              Đóng
            </Button>
            {proactiveCtx && (
              <Button
                type="button"
                onClick={handleOpenChatbot}
                className={cn(
                  'rounded-xl px-4 text-xs font-semibold text-white shadow-sm',
                  isCrisis
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-teal-600 hover:bg-teal-700',
                )}
              >
                <MessageCircleHeart className="mr-1.5 h-4 w-4" />
                Trò chuyện cùng Trợ lý SentiMeta
              </Button>
            )}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
};
