/**
 * Unified Media Upload Architecture Types & Limits
 * Mirrors backend `@repo/dtos` (`media-upload-limits.ts` & `media.dto.ts`).
 */

import { MediaType } from './enums';

export enum MediaPurpose {
  USER_COVER = 'USER_COVER',
  GROUP_COVER = 'GROUP_COVER',
  POST_MEDIA = 'POST_MEDIA',
  COMMENT_MEDIA = 'COMMENT_MEDIA',
  CHAT_MEDIA = 'CHAT_MEDIA',
  MUSIC_AUDIO = 'MUSIC_AUDIO',
  MUSIC_COVER = 'MUSIC_COVER',
}

export enum MediaVisibility {
  PUBLIC = 'public',
  AUTHENTICATED = 'authenticated',
}

export enum MediaResourceType {
  IMAGE = 'image',
  VIDEO = 'video',
  RAW = 'raw',
}

export enum MediaStatus {
  PENDING = 'PENDING',
  UPLOADED = 'UPLOADED',
  ATTACHED = 'ATTACHED',
  DELETED = 'DELETED',
  FAILED = 'FAILED',
}

export const IMAGE_MIME_ALLOWLIST: readonly string[] = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
];

export const VIDEO_MIME_ALLOWLIST: readonly string[] = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-m4v',
];

export const CHAT_AUDIO_MIME_ALLOWLIST: readonly string[] = [
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
];

export const MUSIC_AUDIO_MIME_ALLOWLIST: readonly string[] = [
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
];

export const RAW_FILE_MIME_ALLOWLIST: readonly string[] = [
  'application/pdf',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/x-zip-compressed',
  'text/plain',
];

export const MAX_VIDEO_DURATION_SECONDS = 60;

export interface MediaPurposeLimitRule {
  maxBytes: number;
  maxBytesByType?: Partial<Record<MediaType, number>>;
  maxDurationSeconds?: number;
  maxFilesPerBatch?: number;
  allowedMediaTypes: readonly MediaType[];
  allowedMimeTypes: readonly string[];
  defaultVisibility: MediaVisibility;
  requiresAdmin?: boolean;
}

export const MEDIA_PURPOSE_LIMITS: Record<MediaPurpose, MediaPurposeLimitRule> =
  {
    [MediaPurpose.USER_COVER]: {
      maxBytes: 2 * 1024 * 1024,
      maxBytesByType: {
        [MediaType.IMAGE]: 2 * 1024 * 1024,
      },
      maxFilesPerBatch: 1,
      allowedMediaTypes: [MediaType.IMAGE],
      allowedMimeTypes: IMAGE_MIME_ALLOWLIST,
      defaultVisibility: MediaVisibility.PUBLIC,
    },
    [MediaPurpose.GROUP_COVER]: {
      maxBytes: 2 * 1024 * 1024,
      maxBytesByType: {
        [MediaType.IMAGE]: 2 * 1024 * 1024,
      },
      maxFilesPerBatch: 1,
      allowedMediaTypes: [MediaType.IMAGE],
      allowedMimeTypes: IMAGE_MIME_ALLOWLIST,
      defaultVisibility: MediaVisibility.PUBLIC,
    },
    [MediaPurpose.POST_MEDIA]: {
      maxBytes: 15 * 1024 * 1024,
      maxBytesByType: {
        [MediaType.IMAGE]: 5 * 1024 * 1024,
        [MediaType.VIDEO]: 15 * 1024 * 1024,
      },
      maxDurationSeconds: MAX_VIDEO_DURATION_SECONDS,
      maxFilesPerBatch: 6,
      allowedMediaTypes: [MediaType.IMAGE, MediaType.VIDEO],
      allowedMimeTypes: [...IMAGE_MIME_ALLOWLIST, ...VIDEO_MIME_ALLOWLIST],
      defaultVisibility: MediaVisibility.PUBLIC,
    },
    [MediaPurpose.COMMENT_MEDIA]: {
      maxBytes: 15 * 1024 * 1024,
      maxBytesByType: {
        [MediaType.IMAGE]: 5 * 1024 * 1024,
        [MediaType.VIDEO]: 15 * 1024 * 1024,
      },
      maxDurationSeconds: MAX_VIDEO_DURATION_SECONDS,
      maxFilesPerBatch: 6,
      allowedMediaTypes: [MediaType.IMAGE, MediaType.VIDEO],
      allowedMimeTypes: [...IMAGE_MIME_ALLOWLIST, ...VIDEO_MIME_ALLOWLIST],
      defaultVisibility: MediaVisibility.PUBLIC,
    },
    [MediaPurpose.CHAT_MEDIA]: {
      maxBytes: 15 * 1024 * 1024,
      maxBytesByType: {
        [MediaType.IMAGE]: 5 * 1024 * 1024,
        [MediaType.VIDEO]: 15 * 1024 * 1024,
        [MediaType.AUDIO]: 3 * 1024 * 1024,
        [MediaType.FILE]: 5 * 1024 * 1024,
      },
      maxDurationSeconds: MAX_VIDEO_DURATION_SECONDS,
      allowedMediaTypes: [
        MediaType.IMAGE,
        MediaType.VIDEO,
        MediaType.AUDIO,
        MediaType.FILE,
      ],
      allowedMimeTypes: [
        ...IMAGE_MIME_ALLOWLIST,
        ...VIDEO_MIME_ALLOWLIST,
        ...CHAT_AUDIO_MIME_ALLOWLIST,
        ...RAW_FILE_MIME_ALLOWLIST,
      ],
      defaultVisibility: MediaVisibility.AUTHENTICATED,
    },
    [MediaPurpose.MUSIC_AUDIO]: {
      maxBytes: 10 * 1024 * 1024,
      maxBytesByType: {
        [MediaType.AUDIO]: 10 * 1024 * 1024,
      },
      maxFilesPerBatch: 1,
      allowedMediaTypes: [MediaType.AUDIO],
      allowedMimeTypes: MUSIC_AUDIO_MIME_ALLOWLIST,
      defaultVisibility: MediaVisibility.PUBLIC,
      requiresAdmin: true,
    },
    [MediaPurpose.MUSIC_COVER]: {
      maxBytes: 2 * 1024 * 1024,
      maxBytesByType: {
        [MediaType.IMAGE]: 2 * 1024 * 1024,
      },
      maxFilesPerBatch: 1,
      allowedMediaTypes: [MediaType.IMAGE],
      allowedMimeTypes: IMAGE_MIME_ALLOWLIST,
      defaultVisibility: MediaVisibility.PUBLIC,
      requiresAdmin: true,
    },
  };

// ==================== API DTOs ====================

export interface CreateUploadSignatureRequest {
  purpose: MediaPurpose;
  fileName: string;
  mimeType: string;
  size: number;
  duration?: number;
  visibility?: MediaVisibility;
}

export interface UploadSignatureResponse {
  signature: string;
  timestamp: number;
  publicId: string;
  resourceType: MediaResourceType;
  type: 'upload' | 'authenticated';
  apiKey: string;
  cloudName: string;
  overwrite: boolean;
}

export interface ConfirmMediaUploadRequest {
  publicId: string;
  version: number;
  signature: string;
  secureUrl?: string;
  url?: string;
  bytes: number;
  width?: number;
  height?: number;
  duration?: number;
  format?: string;
  fileName?: string;
  mimeType?: string;
}

export interface AbandonMediaUploadRequest {
  publicIds: string[];
}

export interface AbandonMediaUploadResponse {
  deletedCount: number;
}

export interface CreateDownloadUrlRequest {
  publicId: string;
  conversationId?: string;
}

export interface DownloadUrlResponse {
  downloadUrl: string;
  expiresAt: string;
}

export interface MediaRecordDTO {
  publicId: string;
  url: string;
  type: MediaType;
  resourceType: MediaResourceType;
  visibility: MediaVisibility;
  purpose?: MediaPurpose;
  fileName?: string;
  mimeType?: string;
  size?: number;
  width?: number;
  height?: number;
  duration?: number;
  thumbnailUrl?: string;
  status: MediaStatus;
}
