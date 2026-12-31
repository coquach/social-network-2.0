'use client';

import * as React from 'react';
import Image from 'next/image';
import {
  AlertCircle,
  BookOpen,
  FileText,
  Globe,
  Headphones,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Replace,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { MediaPurpose, MediaType } from '@repo/shared';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { createCloudinaryUploadService } from '@/lib/services/cloudinary-upload.service';
import { cn } from '@/lib/utils';
import {
  CreateInterventionResourceDTO,
  InterventionMediaType,
  InterventionResourceDTO,
  TargetRiskLevel,
} from '@/models/emotion/adminInterventionDTO';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resource: InterventionResourceDTO | null;
  onSubmit: (dto: CreateInterventionResourceDTO) => Promise<void>;
  loading?: boolean;
};

type UploadState = {
  uploading: boolean;
  progress: number;
  error: string | null;
  fileName: string | null;
};

const INITIAL_UPLOAD_STATE: UploadState = {
  uploading: false,
  progress: 0,
  error: null,
  fileName: null,
};

const uploadService = createCloudinaryUploadService();

const IMAGE_ACCEPT =
  'image/jpeg,image/jpg,image/png,image/webp,image/gif,image/heic,image/heif';
const VIDEO_ACCEPT = 'video/mp4,video/webm,video/quicktime,video/x-m4v';

const RISK_LEVELS: {
  value: TargetRiskLevel;
  label: string;
  desc: string;
  activeClass: string;
  badgeClass: string;
}[] = [
  {
    value: 'MILD_STRESS',
    label: 'Căng thẳng nhẹ',
    desc: 'Người dùng có cảm xúc mệt mỏi hoặc lo lắng nhẹ',
    activeClass: 'border-sky-400 bg-sky-50/70 ring-1 ring-sky-200',
    badgeClass: 'bg-sky-100 text-sky-700',
  },
  {
    value: 'MODERATE_RISK',
    label: 'Rủi ro vừa',
    desc: 'Cảm xúc tiêu cực diễn ra liên tục nhiều ngày',
    activeClass: 'border-amber-400 bg-amber-50/70 ring-1 ring-amber-200',
    badgeClass: 'bg-amber-100 text-amber-800',
  },
  {
    value: 'HIGH_RISK',
    label: 'Rủi ro cao',
    desc: 'Nguy cơ trầm cảm hoặc kiệt quệ cảm xúc',
    activeClass: 'border-orange-400 bg-orange-50/70 ring-1 ring-orange-200',
    badgeClass: 'bg-orange-100 text-orange-800',
  },
  {
    value: 'CRISIS',
    label: 'Khủng hoảng',
    desc: 'Cần can thiệp khẩn cấp tức thời',
    activeClass: 'border-rose-400 bg-rose-50/70 ring-1 ring-rose-200',
    badgeClass: 'bg-rose-100 text-rose-800',
  },
];

const MEDIA_TYPES: {
  value: InterventionMediaType;
  label: string;
  shortLabel: string;
  placeholder: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: 'INFOGRAPHIC',
    label: 'Infographic (Ảnh đồ họa thông tin)',
    shortLabel: 'Infographic',
    placeholder: 'https://cdn.domain.com/infographics/hit-tho-4-7-8.png',
    icon: Layers,
  },
  {
    value: 'IMAGE',
    label: 'Hình ảnh (Image)',
    shortLabel: 'Hình ảnh',
    placeholder: 'https://cdn.domain.com/images/huong-dan.jpg',
    icon: ImageIcon,
  },
  {
    value: 'VIDEO',
    label: 'Video hướng dẫn (Clip)',
    shortLabel: 'Video',
    placeholder: 'https://cdn.domain.com/videos/bai-tap-tho.mp4',
    icon: Video,
  },
  {
    value: 'PDF_DOCUMENT',
    label: 'PDF Document (Tài liệu hướng dẫn PDF)',
    shortLabel: 'PDF',
    placeholder: 'https://cdn.domain.com/documents/hit-tho-4-7-8.pdf',
    icon: FileText,
  },
  {
    value: 'AUDIO',
    label: 'Audio dẫn thiền / Thư giãn',
    shortLabel: 'Audio',
    placeholder: 'https://cdn.domain.com/audio/thien-thu-gian.mp3',
    icon: Headphones,
  },
  {
    value: 'EXTERNAL_LINK',
    label: 'Liên kết bài viết y khoa ngoài',
    shortLabel: 'Liên kết ngoài',
    placeholder: 'https://moh.gov.vn/bai-viet-huong-dan',
    icon: Globe,
  },
];

const isImageBasedMediaType = (type: InterventionMediaType) =>
  type === 'IMAGE' || type === 'INFOGRAPHIC';

const isUploadableMediaType = (type: InterventionMediaType) =>
  type === 'IMAGE' || type === 'INFOGRAPHIC' || type === 'VIDEO';

const getUploadMetaForMediaType = (type: InterventionMediaType) => {
  if (type === 'VIDEO') {
    return {
      sdkType: MediaType.VIDEO,
      accept: VIDEO_ACCEPT,
      hint: 'MP4, WebM, MOV • Tối đa 15MB',
      label: 'Tải lên video hướng dẫn',
    };
  }
  return {
    sdkType: MediaType.IMAGE,
    accept: IMAGE_ACCEPT,
    hint: 'PNG, JPG, WebP, GIF • Tối đa 5MB',
    label:
      type === 'INFOGRAPHIC' ? 'Tải lên ảnh Infographic' : 'Tải lên hình ảnh',
  };
};

function SectionHeader({
  step,
  title,
  description,
  icon: Icon,
}: {
  step: number;
  title: string;
  description?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-xs font-bold text-sky-700">
        {step}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <Icon className="h-3.5 w-3.5 shrink-0 text-sky-600" />
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
            {title}
          </h3>
        </div>
        {description && (
          <p className="mt-0.5 text-[11px] text-slate-500">{description}</p>
        )}
      </div>
    </div>
  );
}

export function EmotionResourceModal({
  open,
  onOpenChange,
  resource,
  onSubmit,
  loading,
}: Props) {
  const isEditing = Boolean(resource);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [sourceOrganization, setSourceOrganization] = React.useState('');
  const [mediaType, setMediaType] =
    React.useState<InterventionMediaType>('INFOGRAPHIC');
  const [mediaUrl, setMediaUrl] = React.useState('');
  const [mediaInputMode, setMediaInputMode] = React.useState<'upload' | 'url'>(
    'upload',
  );
  const [referenceUrl, setReferenceUrl] = React.useState('');
  const [thumbnailUrl, setThumbnailUrl] = React.useState('');
  const [targetRiskLevels, setTargetRiskLevels] = React.useState<
    TargetRiskLevel[]
  >(['MILD_STRESS', 'MODERATE_RISK']);
  const [priority, setPriority] = React.useState(0);
  const [isActive, setIsActive] = React.useState(true);

  const [mediaUpload, setMediaUpload] =
    React.useState<UploadState>(INITIAL_UPLOAD_STATE);
  const [thumbnailUpload, setThumbnailUpload] =
    React.useState<UploadState>(INITIAL_UPLOAD_STATE);
  const [isDraggingMedia, setIsDraggingMedia] = React.useState(false);
  const [isDraggingThumb, setIsDraggingThumb] = React.useState(false);

  const mediaInputRef = React.useRef<HTMLInputElement>(null);
  const thumbInputRef = React.useRef<HTMLInputElement>(null);
  const mediaAbortRef = React.useRef<AbortController | null>(null);
  const thumbAbortRef = React.useRef<AbortController | null>(null);

  const abortPendingUploads = React.useCallback(() => {
    mediaAbortRef.current?.abort();
    mediaAbortRef.current = null;
    thumbAbortRef.current?.abort();
    thumbAbortRef.current = null;
  }, []);

  React.useEffect(() => {
    if (!open) {
      abortPendingUploads();
      setIsDraggingMedia(false);
      setIsDraggingThumb(false);
      return;
    }

    if (resource) {
      setTitle(resource.title || '');
      setDescription(resource.description || '');
      setSourceOrganization(resource.sourceOrganization || '');
      const initialType = resource.mediaType || 'INFOGRAPHIC';
      setMediaType(initialType);
      setMediaUrl(resource.mediaUrl || '');
      setMediaInputMode(isUploadableMediaType(initialType) ? 'upload' : 'url');
      setReferenceUrl(resource.referenceUrl || '');
      setThumbnailUrl(resource.thumbnailUrl || '');
      setTargetRiskLevels(
        resource.targetRiskLevels?.length
          ? resource.targetRiskLevels
          : ['MILD_STRESS', 'MODERATE_RISK'],
      );
      setPriority(resource.priority ?? 0);
      setIsActive(resource.isActive ?? true);
    } else {
      setTitle('');
      setDescription('');
      setSourceOrganization('');
      setMediaType('INFOGRAPHIC');
      setMediaUrl('');
      setMediaInputMode('upload');
      setReferenceUrl('');
      setThumbnailUrl('');
      setTargetRiskLevels(['MILD_STRESS', 'MODERATE_RISK']);
      setPriority(0);
      setIsActive(true);
    }

    setMediaUpload(INITIAL_UPLOAD_STATE);
    setThumbnailUpload(INITIAL_UPLOAD_STATE);
  }, [resource, open, abortPendingUploads]);

  React.useEffect(() => {
    return () => abortPendingUploads();
  }, [abortPendingUploads]);

  const handleMediaTypeChange = (nextType: InterventionMediaType) => {
    if (nextType === mediaType) return;
    mediaAbortRef.current?.abort();
    mediaAbortRef.current = null;
    if (isImageBasedMediaType(nextType)) {
      thumbAbortRef.current?.abort();
      thumbAbortRef.current = null;
      setThumbnailUpload(INITIAL_UPLOAD_STATE);
    }
    setMediaType(nextType);
    setMediaUpload(INITIAL_UPLOAD_STATE);
    setMediaInputMode(isUploadableMediaType(nextType) ? 'upload' : 'url');
  };

  const handleUploadMediaFile = async (file: File | undefined | null) => {
    if (!file || !isUploadableMediaType(mediaType)) return;
    const meta = getUploadMetaForMediaType(mediaType);

    mediaAbortRef.current?.abort();
    const controller = new AbortController();
    mediaAbortRef.current = controller;

    setMediaUpload({
      uploading: true,
      progress: 0,
      error: null,
      fileName: file.name,
    });

    try {
      const result = await uploadService.uploadFile(
        { file, type: meta.sdkType },
        {
          purpose: MediaPurpose.POST_MEDIA,
          signal: controller.signal,
          onProgress: (progress) => {
            setMediaUpload((prev) => ({
              ...prev,
              progress: Math.round(progress),
            }));
          },
        },
      );

      setMediaUrl(result.url);
      setMediaUpload({
        uploading: false,
        progress: 100,
        error: null,
        fileName: result.fileName || file.name,
      });
      toast.success('Đã tải lên file media thành công.');
    } catch (error) {
      if (controller.signal.aborted) return;
      const message =
        error instanceof Error
          ? error.message
          : 'Không thể tải lên file media. Vui lòng thử lại.';
      setMediaUpload({
        uploading: false,
        progress: 0,
        error: message,
        fileName: null,
      });
      toast.error(message);
    } finally {
      if (mediaAbortRef.current === controller) {
        mediaAbortRef.current = null;
      }
      if (mediaInputRef.current) {
        mediaInputRef.current.value = '';
      }
    }
  };

  const handleUploadThumbnailFile = async (file: File | undefined | null) => {
    if (!file) return;

    thumbAbortRef.current?.abort();
    const controller = new AbortController();
    thumbAbortRef.current = controller;

    setThumbnailUpload({
      uploading: true,
      progress: 0,
      error: null,
      fileName: file.name,
    });

    try {
      const result = await uploadService.uploadFile(
        { file, type: MediaType.IMAGE },
        {
          purpose: MediaPurpose.POST_MEDIA,
          signal: controller.signal,
          onProgress: (progress) => {
            setThumbnailUpload((prev) => ({
              ...prev,
              progress: Math.round(progress),
            }));
          },
        },
      );

      setThumbnailUrl(result.url);
      setThumbnailUpload({
        uploading: false,
        progress: 100,
        error: null,
        fileName: result.fileName || file.name,
      });
      toast.success('Đã tải lên ảnh bìa thành công.');
    } catch (error) {
      if (controller.signal.aborted) return;
      const message =
        error instanceof Error
          ? error.message
          : 'Không thể tải lên ảnh bìa. Vui lòng thử lại.';
      setThumbnailUpload({
        uploading: false,
        progress: 0,
        error: message,
        fileName: null,
      });
      toast.error(message);
    } finally {
      if (thumbAbortRef.current === controller) {
        thumbAbortRef.current = null;
      }
      if (thumbInputRef.current) {
        thumbInputRef.current.value = '';
      }
    }
  };

  const handleCancelMediaUpload = () => {
    mediaAbortRef.current?.abort();
    mediaAbortRef.current = null;
    setMediaUpload(INITIAL_UPLOAD_STATE);
  };

  const handleCancelThumbUpload = () => {
    thumbAbortRef.current?.abort();
    thumbAbortRef.current = null;
    setThumbnailUpload(INITIAL_UPLOAD_STATE);
  };

  const handleDropMedia = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingMedia(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleUploadMediaFile(file);
    }
  };

  const handleDropThumb = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingThumb(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleUploadThumbnailFile(file);
    }
  };

  const handleToggleRiskLevel = (level: TargetRiskLevel) => {
    setTargetRiskLevels((prev) => {
      if (prev.includes(level)) {
        if (prev.length === 1) return prev; // Keep at least one
        return prev.filter((item) => item !== level);
      }
      return [...prev, level];
    });
  };

  const showThumbnailField = !isImageBasedMediaType(mediaType);
  const isUploadingAny =
    mediaUpload.uploading || (showThumbnailField && thumbnailUpload.uploading);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      isUploadingAny ||
      !title.trim() ||
      !description.trim() ||
      !mediaUrl.trim() ||
      !targetRiskLevels.length
    ) {
      return;
    }

    const dto: CreateInterventionResourceDTO = {
      title: title.trim(),
      description: description.trim(),
      sourceOrganization: sourceOrganization.trim() || undefined,
      mediaType,
      mediaUrl: mediaUrl.trim(),
      referenceUrl: referenceUrl.trim() || undefined,
      thumbnailUrl: showThumbnailField
        ? thumbnailUrl.trim() || undefined
        : mediaUrl.trim() || undefined,
      targetRiskLevels,
      priority: Number(priority) || 0,
      isActive,
    };

    await onSubmit(dto);
  };

  const activeMediaMeta =
    MEDIA_TYPES.find((item) => item.value === mediaType) ?? MEDIA_TYPES[0];
  const ActiveMediaIcon = activeMediaMeta.icon;
  const canUploadMedia = isUploadableMediaType(mediaType);
  const uploadMeta = getUploadMetaForMediaType(mediaType);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden rounded-2xl border-slate-200 bg-white p-0 shadow-2xl sm:max-w-3xl">
        {/* FIXED HEADER */}
        <div className="shrink-0 border-b border-slate-100 bg-linear-to-r from-sky-50 via-white to-white px-6 py-4 pr-12">
          <DialogHeader className="space-y-1 border-0 bg-transparent p-0 text-left">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-sky-50 text-sky-600 shadow-2xs">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                  {isEditing
                    ? 'Cập nhật Bài Tập / Tài Liệu'
                    : 'Đăng Bài Tập / Tài Liệu Hỗ Trợ'}
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  Tài nguyên thẩm định y khoa & bài tập điều hòa cảm xúc gửi
                  tới người dùng cộng đồng.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
        </div>

        {/* SCROLLABLE FORM BODY */}
        <form
          id="emotion-resource-form"
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="min-w-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto px-6 py-5 text-sm">
            {/* SECTION 1: THÔNG TIN CƠ BẢN */}
            <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <SectionHeader
                step={1}
                title="Thông tin cơ bản"
                description="Tên bài tập, nguồn phát hành uy tín và mô tả ngắn gọn cách thực hành."
                icon={Sparkles}
              />

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="resource-title"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Tiêu đề Bài tập / Tài liệu{' '}
                    <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="resource-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ví dụ: Kỹ thuật hít thở 4-7-8 xoa dịu căng thẳng tức thì"
                    required
                    className="h-10 rounded-xl border-slate-200 text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="min-w-0 space-y-1.5">
                    <Label
                      htmlFor="resource-org"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Tổ chức / Nguồn y tế phát hành
                    </Label>
                    <Input
                      id="resource-org"
                      value={sourceOrganization}
                      onChange={(e) => setSourceOrganization(e.target.value)}
                      placeholder="Bộ Y Tế, Viện Sức Khỏe Tâm Thần, WHO..."
                      className="h-10 rounded-xl border-slate-200 text-xs"
                    />
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    <Label className="text-xs font-semibold text-slate-700">
                      Định dạng Media <span className="text-rose-500">*</span>
                    </Label>
                    <Select
                      value={mediaType}
                      onValueChange={(val) =>
                        handleMediaTypeChange(val as InterventionMediaType)
                      }
                    >
                      <SelectTrigger className="h-10 w-full rounded-xl border-slate-200 text-xs font-medium">
                        <SelectValue placeholder="Chọn định dạng" />
                      </SelectTrigger>
                      <SelectContent>
                        {MEDIA_TYPES.map((type) => (
                          <SelectItem
                            key={type.value}
                            value={type.value}
                            className="text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <type.icon className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                              <span className="truncate">{type.label}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="resource-description"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Mô tả tóm tắt nội dung{' '}
                    <span className="text-rose-500">*</span>
                  </Label>
                  <Textarea
                    id="resource-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Hướng dẫn chi tiết từng bước thực hành kỹ thuật thở giúp hạ nhịp tim và cân bằng hệ thần kinh..."
                    required
                    rows={3}
                    className="resize-none rounded-xl border-slate-200 text-xs leading-relaxed"
                  />
                </div>
              </div>
            </section>

            {/* SECTION 2: MEDIA & ẢNH BÌA */}
            <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <SectionHeader
                step={2}
                title={showThumbnailField ? 'Media & Ảnh bìa' : 'File Media'}
                description={
                  showThumbnailField
                    ? canUploadMedia
                      ? 'Tải tệp trực tiếp lên Cloudinary hoặc dán đường dẫn URL, kèm ảnh bìa tùy chọn.'
                      : 'Nhập đường dẫn URL trực tiếp. Ảnh bìa là tùy chọn (nếu để trống sẽ hiện icon mặc định theo loại media).'
                    : 'Tải ảnh trực tiếp lên Cloudinary hoặc dán đường dẫn URL. Ảnh này sẽ tự động dùng làm ảnh hiển thị.'
                }
                icon={UploadCloud}
              />

              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                {/* MEDIA FILE / URL */}
                <div
                  className={cn(
                    'min-w-0 space-y-2',
                    showThumbnailField ? 'md:col-span-7' : 'md:col-span-12',
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="text-xs font-semibold text-slate-700">
                      File Media ({activeMediaMeta.shortLabel}){' '}
                      <span className="text-rose-500">*</span>
                    </Label>

                    {canUploadMedia && (
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                        <button
                          type="button"
                          onClick={() => setMediaInputMode('upload')}
                          className={cn(
                            'rounded-md px-2.5 py-1 text-[11px] font-medium transition',
                            mediaInputMode === 'upload'
                              ? 'bg-white text-sky-700 shadow-2xs'
                              : 'text-slate-500 hover:text-slate-700',
                          )}
                        >
                          Tải tệp
                        </button>
                        <button
                          type="button"
                          onClick={() => setMediaInputMode('url')}
                          className={cn(
                            'rounded-md px-2.5 py-1 text-[11px] font-medium transition',
                            mediaInputMode === 'url'
                              ? 'bg-white text-sky-700 shadow-2xs'
                              : 'text-slate-500 hover:text-slate-700',
                          )}
                        >
                          Dán URL
                        </button>
                      </div>
                    )}
                  </div>

                  {canUploadMedia ? (
                    <>
                      <input
                        ref={mediaInputRef}
                        type="file"
                        accept={uploadMeta.accept}
                        className="hidden"
                        onChange={(e) => {
                          void handleUploadMediaFile(e.target.files?.[0]);
                        }}
                      />

                      {mediaInputMode === 'upload' ? (
                        <div className="space-y-2">
                          {mediaUpload.uploading ? (
                            <div className="flex h-44 flex-col items-center justify-center gap-3 rounded-xl border border-sky-200 bg-sky-50/50 px-4 text-center">
                              <Loader2 className="h-6 w-6 animate-spin text-sky-600" />
                              <div className="w-full max-w-xs space-y-1.5">
                                <p className="truncate text-xs font-medium text-slate-700">
                                  Đang tải {mediaUpload.fileName || 'tệp'}...
                                </p>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-sky-100">
                                  <div
                                    className="h-full rounded-full bg-sky-600 transition-all duration-200"
                                    style={{
                                      width: `${Math.min(100, mediaUpload.progress)}%`,
                                    }}
                                  />
                                </div>
                                <div className="flex items-center justify-between text-[11px] text-slate-500">
                                  <span>{mediaUpload.progress}%</span>
                                  <button
                                    type="button"
                                    onClick={handleCancelMediaUpload}
                                    className="font-medium text-rose-600 hover:underline"
                                  >
                                    Hủy tải
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : mediaUrl.trim() ? (
                            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                              <div className="relative flex h-44 w-full items-center justify-center overflow-hidden bg-slate-100/80">
                                {mediaType === 'VIDEO' ? (
                                  <video
                                    src={mediaUrl}
                                    controls
                                    className="h-full w-full bg-black object-contain"
                                  />
                                ) : (
                                  <Image
                                    src={mediaUrl}
                                    alt={title || 'Xem trước media'}
                                    fill
                                    unoptimized
                                    sizes="(max-width: 768px) 100vw, 440px"
                                    className="object-contain"
                                  />
                                )}
                              </div>
                              <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2">
                                <span
                                  className="min-w-0 flex-1 truncate font-mono text-[11px] text-slate-500"
                                  title={mediaUrl}
                                >
                                  {mediaUpload.fileName || mediaUrl}
                                </span>
                                <div className="flex shrink-0 items-center gap-1">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => mediaInputRef.current?.click()}
                                    className="h-7 rounded-lg px-2 text-[11px] text-sky-700 hover:bg-sky-50 hover:text-sky-800"
                                  >
                                    <Replace className="mr-1 h-3 w-3" />
                                    Đổi
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setMediaUrl('');
                                      setMediaUpload(INITIAL_UPLOAD_STATE);
                                    }}
                                    className="h-7 rounded-lg px-2 text-[11px] text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                  >
                                    <Trash2 className="mr-1 h-3 w-3" />
                                    Xóa
                                  </Button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={() => mediaInputRef.current?.click()}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  mediaInputRef.current?.click();
                                }
                              }}
                              onDragOver={(e) => {
                                e.preventDefault();
                                setIsDraggingMedia(true);
                              }}
                              onDragLeave={() => setIsDraggingMedia(false)}
                              onDrop={handleDropMedia}
                              className={cn(
                                'flex h-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 text-center transition',
                                isDraggingMedia
                                  ? 'border-sky-500 bg-sky-50 text-sky-700'
                                  : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-sky-300 hover:bg-sky-50/40',
                              )}
                            >
                              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-100 bg-white text-sky-600 shadow-2xs">
                                <UploadCloud className="h-5 w-5" />
                              </div>
                              <div className="space-y-0.5">
                                <p className="text-xs font-semibold text-slate-800">
                                  {uploadMeta.label}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Kéo thả hoặc nhấn để chọn tệp
                                </p>
                                <p className="text-[10px] font-medium text-slate-400">
                                  {uploadMeta.hint}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <div className="relative">
                            <Link2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                            <Input
                              type="url"
                              value={mediaUrl}
                              onChange={(e) => setMediaUrl(e.target.value)}
                              placeholder={activeMediaMeta.placeholder}
                              required
                              className="h-10 rounded-xl border-slate-200 pl-9 font-mono text-xs"
                            />
                          </div>
                          {mediaUrl.trim() && (
                            <div className="relative flex h-32 w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                              {mediaType === 'VIDEO' ? (
                                <video
                                  src={mediaUrl}
                                  controls
                                  className="h-full w-full bg-black object-contain"
                                />
                              ) : (
                                <Image
                                  src={mediaUrl}
                                  alt={title || 'Xem trước media'}
                                  fill
                                  unoptimized
                                  sizes="(max-width: 768px) 100vw, 440px"
                                  className="object-contain"
                                />
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {mediaUpload.error && (
                        <p className="flex items-start gap-1.5 text-[11px] text-rose-600">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span className="min-w-0 break-words">
                            {mediaUpload.error}
                          </span>
                        </p>
                      )}
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="relative">
                        <ActiveMediaIcon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                          type="url"
                          value={mediaUrl}
                          onChange={(e) => setMediaUrl(e.target.value)}
                          placeholder={activeMediaMeta.placeholder}
                          required
                          className="h-10 rounded-xl border-slate-200 pl-9 font-mono text-xs"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {mediaType === 'PDF_DOCUMENT'
                          ? 'Dán đường dẫn trực tiếp tới tệp PDF (ưu tiên HTTPS).'
                          : mediaType === 'AUDIO'
                            ? 'Dán đường dẫn trực tiếp tới tệp audio (MP3/M4A/WAV).'
                            : 'Dán đường dẫn bài viết y khoa từ nguồn chính thống.'}
                      </p>
                    </div>
                  )}
                </div>

                {/* THUMBNAIL UPLOAD */}
                {showThumbnailField && (
                <div className="min-w-0 space-y-2 md:col-span-5">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs font-semibold text-slate-700">
                      Ảnh bìa (Thumbnail)
                    </Label>
                    <Badge
                      variant="outline"
                      className="border-slate-200 bg-slate-50 px-1.5 py-0 text-[10px] font-normal text-slate-500"
                    >
                      Tùy chọn
                    </Badge>
                  </div>

                  <input
                    ref={thumbInputRef}
                    type="file"
                    accept={IMAGE_ACCEPT}
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadThumbnailFile(e.target.files?.[0]);
                    }}
                  />

                  {thumbnailUpload.uploading ? (
                    <div className="flex h-36 flex-col items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50/50 px-4 text-center">
                      <Loader2 className="h-5 w-5 animate-spin text-sky-600" />
                      <div className="w-full space-y-1">
                        <p className="truncate text-[11px] font-medium text-slate-700">
                          {thumbnailUpload.fileName || 'Đang tải ảnh bìa...'}
                        </p>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-100">
                          <div
                            className="h-full rounded-full bg-sky-600 transition-all duration-200"
                            style={{
                              width: `${Math.min(100, thumbnailUpload.progress)}%`,
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>{thumbnailUpload.progress}%</span>
                          <button
                            type="button"
                            onClick={handleCancelThumbUpload}
                            className="font-medium text-rose-600 hover:underline"
                          >
                            Hủy
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : thumbnailUrl.trim() ? (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      <div className="relative h-36 w-full overflow-hidden bg-slate-100">
                        <Image
                          src={thumbnailUrl}
                          alt="Xem trước ảnh bìa"
                          fill
                          unoptimized
                          sizes="(max-width: 768px) 100vw, 300px"
                          className="object-cover"
                        />
                        <div className="absolute top-2 right-2 flex items-center gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="secondary"
                            onClick={() => thumbInputRef.current?.click()}
                            title="Đổi ảnh bìa"
                            className="h-7 w-7 rounded-lg bg-white/90 text-slate-700 shadow-sm hover:bg-white hover:text-sky-700"
                          >
                            <Replace className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="secondary"
                            onClick={() => {
                              setThumbnailUrl('');
                              setThumbnailUpload(INITIAL_UPLOAD_STATE);
                            }}
                            title="Xóa ảnh bìa"
                            className="h-7 w-7 rounded-lg bg-white/90 text-rose-600 shadow-sm hover:bg-white hover:text-rose-700"
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => thumbInputRef.current?.click()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          thumbInputRef.current?.click();
                        }
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingThumb(true);
                      }}
                      onDragLeave={() => setIsDraggingThumb(false)}
                      onDrop={handleDropThumb}
                      className={cn(
                        'flex h-36 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-3 text-center transition',
                        isDraggingThumb
                          ? 'border-sky-500 bg-sky-50 text-sky-700'
                          : 'border-slate-200 bg-slate-50/70 text-slate-500 hover:border-sky-300 hover:bg-sky-50/40',
                      )}
                    >
                      <ImageIcon className="h-5 w-5 text-slate-400" />
                      <p className="text-xs font-medium text-slate-700">
                        Tải ảnh bìa
                      </p>
                      <p className="text-[10px] text-slate-400">
                        PNG, JPG, WebP • ≤ 5MB
                      </p>
                    </div>
                  )}

                  {/* Fallback URL input for Thumbnail */}
                  <div className="relative">
                    <Link2 className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      type="url"
                      value={thumbnailUrl}
                      onChange={(e) => setThumbnailUrl(e.target.value)}
                      placeholder="Hoặc dán URL ảnh bìa..."
                      className="h-8 rounded-lg border-slate-200 pl-8 font-mono text-[11px]"
                    />
                  </div>

                  {thumbnailUpload.error && (
                    <p className="flex items-start gap-1 text-[11px] text-rose-600">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 break-words">
                        {thumbnailUpload.error}
                      </span>
                    </p>
                  )}
                </div>
                )}
              </div>

              {/* REFERENCE URL */}
              <div className="space-y-1.5 border-t border-slate-100 pt-3">
                <Label
                  htmlFor="resource-reference-url"
                  className="text-xs font-semibold text-slate-700"
                >
                  Link bài viết gốc / tham chiếu y khoa (tùy chọn)
                </Label>
                <div className="relative">
                  <Globe className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="resource-reference-url"
                    type="url"
                    value={referenceUrl}
                    onChange={(e) => setReferenceUrl(e.target.value)}
                    placeholder="https://moh.gov.vn/..."
                    className="h-9 rounded-xl border-slate-200 pl-9 font-mono text-xs"
                  />
                </div>
              </div>
            </section>

            {/* SECTION 3: CẤP ĐỘ RỦI RO & HIỂN THỊ */}
            <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <SectionHeader
                step={3}
                title="Cấp độ rủi ro & Hiển thị"
                description="Chọn tối thiểu 1 mức độ cảm xúc áp dụng và cấu hình ưu tiên hiển thị."
                icon={ShieldAlert}
              />

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {RISK_LEVELS.map((risk) => {
                  const checked = targetRiskLevels.includes(risk.value);
                  return (
                    <div
                      key={risk.value}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleToggleRiskLevel(risk.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleRiskLevel(risk.value);
                        }
                      }}
                      className={cn(
                        'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition select-none',
                        checked
                          ? risk.activeClass
                          : 'border-slate-200 bg-slate-50/50 opacity-75 hover:border-slate-300 hover:opacity-100',
                      )}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => handleToggleRiskLevel(risk.value)}
                        onClick={(e) => e.stopPropagation()}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-900">
                            {risk.label}
                          </span>
                          <span
                            className={cn(
                              'rounded px-1.5 py-0.5 font-mono text-[9px] font-medium',
                              checked
                                ? risk.badgeClass
                                : 'bg-slate-200/70 text-slate-600',
                            )}
                          >
                            {risk.value}
                          </span>
                        </div>
                        <p className="text-[11px] leading-snug text-slate-500">
                          {risk.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <Label
                    htmlFor="resource-priority"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Độ ưu tiên (Priority)
                  </Label>
                  <Input
                    id="resource-priority"
                    type="number"
                    min={0}
                    value={priority}
                    onChange={(e) =>
                      setPriority(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="h-8 w-20 rounded-lg border-slate-200 bg-white text-center font-mono text-xs"
                  />
                  <span className="hidden text-[11px] text-slate-400 sm:inline">
                    Số càng cao càng ưu tiên
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <Switch
                    id="resource-active-toggle"
                    checked={isActive}
                    onCheckedChange={setIsActive}
                  />
                  <Label
                    htmlFor="resource-active-toggle"
                    className="cursor-pointer text-xs font-medium text-slate-700"
                  >
                    {isActive ? 'Đang kích hoạt' : 'Tạm tắt'}
                  </Label>
                </div>
              </div>
            </section>
          </div>

          {/* FIXED FOOTER */}
          <div className="shrink-0 border-t border-slate-100 bg-slate-50/80 px-6 py-3.5">
            <DialogFooter className="flex-row items-center justify-between gap-2 border-0 bg-transparent p-0 sm:justify-end">
              {isUploadingAny && (
                <span className="mr-auto flex items-center gap-1.5 text-xs text-sky-700">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Đang tải tệp lên...
                </span>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={loading}
                className="rounded-xl border-slate-200 bg-white text-xs"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={
                  loading ||
                  isUploadingAny ||
                  !title.trim() ||
                  !description.trim() ||
                  !mediaUrl.trim() ||
                  !targetRiskLevels.length
                }
                className="rounded-xl bg-sky-600 px-5 text-xs font-semibold text-white shadow-sm hover:bg-sky-700"
              >
                {loading && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                {isEditing ? 'Lưu Thay Đổi' : 'Đăng Tài Liệu'}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
