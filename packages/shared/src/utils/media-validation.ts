/**
 * Media Upload Validation & Error Utilities
 * Client-side pre-validation matching backend MEDIA_PURPOSE_LIMITS,
 * plus friendly error mapping (including HTTP 429 rate-limit / quota),
 * URL scheme validation, purpose inference, and best-effort abandon cleanup.
 */

import { mediaService } from '../api/services/media.service';
import { MediaType } from '../types/enums';
import {
  MEDIA_PURPOSE_LIMITS,
  MediaPurpose,
  type MediaPurposeLimitRule,
} from '../types/media.types';
import type { IUploadService, UploadResult } from '../types/upload.types';

export interface MediaValidationInput {
  purpose: MediaPurpose;
  fileName?: string;
  mimeType?: string;
  size?: number;
  mediaType?: MediaType;
  duration?: number;
}

export interface MediaValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Strip optional MIME parameters (e.g. "audio/webm;codecs=opus" -> "audio/webm")
 * and normalize to lowercase.
 */
export const normalizeMimeType = (mimeType?: string): string | undefined => {
  if (!mimeType) {
    return undefined;
  }
  const base = mimeType.split(';')[0]?.trim().toLowerCase();
  return base || undefined;
};

/**
 * Validate that a URL uses an allowed external web scheme (http/https)
 * before opening via window.open or Linking.openURL.
 */
export const isSafeExternalUrl = (url?: string | null): boolean => {
  if (!url || typeof url !== 'string') {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

/**
 * Infer MediaPurpose from legacy folder hints when caller omits explicit `purpose`.
 */
export const inferPurposeFromFolder = (
  folder: string | undefined,
  type: MediaType
): MediaPurpose => {
  const normalized = (folder || '').toLowerCase();
  if (normalized.includes('users/cover')) return MediaPurpose.USER_COVER;
  if (
    normalized.includes('groups/') &&
    (normalized.includes('cover') || normalized.includes('avatar'))
  ) {
    return MediaPurpose.GROUP_COVER;
  }
  if (normalized.includes('conversations/') && normalized.includes('avatar')) {
    return MediaPurpose.GROUP_COVER;
  }
  if (normalized.includes('comment')) return MediaPurpose.COMMENT_MEDIA;
  if (normalized.includes('conversation') || normalized.includes('message')) {
    return MediaPurpose.CHAT_MEDIA;
  }
  if (normalized.includes('music')) {
    return type === MediaType.AUDIO
      ? MediaPurpose.MUSIC_AUDIO
      : MediaPurpose.MUSIC_COVER;
  }
  return MediaPurpose.POST_MEDIA;
};

export const formatMediaBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) {
    return Number.isInteger(mb) ? `${mb}MB` : `${mb.toFixed(1)}MB`;
  }
  const kb = bytes / 1024;
  return `${Math.max(1, Math.round(kb))}KB`;
};

export const inferMediaTypeFromMime = (
  mimeType?: string,
  fallback: MediaType = MediaType.FILE
): MediaType => {
  const normalized = normalizeMimeType(mimeType);
  if (!normalized) {
    return fallback;
  }
  if (normalized.startsWith('image/')) {
    return MediaType.IMAGE;
  }
  if (normalized.startsWith('video/')) {
    return MediaType.VIDEO;
  }
  if (normalized.startsWith('audio/')) {
    return MediaType.AUDIO;
  }
  return MediaType.FILE;
};

export const getMaxBytesForPurpose = (
  purpose: MediaPurpose,
  mediaType?: MediaType
): number => {
  const rule = MEDIA_PURPOSE_LIMITS[purpose];
  if (mediaType && rule.maxBytesByType?.[mediaType] !== undefined) {
    return rule.maxBytesByType[mediaType]!;
  }
  return rule.maxBytes;
};

export const getPurposeLimitRule = (
  purpose: MediaPurpose
): MediaPurposeLimitRule => MEDIA_PURPOSE_LIMITS[purpose];

export const validateMediaFile = (
  input: MediaValidationInput
): MediaValidationResult => {
  const rule = MEDIA_PURPOSE_LIMITS[input.purpose];
  if (!rule) {
    return {
      valid: false,
      error: `Mục đích tải lên không hợp lệ: ${input.purpose}`,
    };
  }

  const normalizedMime = normalizeMimeType(input.mimeType);
  const resolvedType =
    input.mediaType ?? inferMediaTypeFromMime(normalizedMime);

  if (!rule.allowedMediaTypes.includes(resolvedType)) {
    return {
      valid: false,
      error: `Loại tệp "${resolvedType}" không được hỗ trợ cho thao tác này.`,
    };
  }

  if (normalizedMime && !rule.allowedMimeTypes.includes(normalizedMime)) {
    return {
      valid: false,
      error: `Định dạng tệp "${input.mimeType}" không được hỗ trợ.`,
    };
  }

  const maxBytes = getMaxBytesForPurpose(input.purpose, resolvedType);
  if (typeof input.size === 'number' && input.size > maxBytes) {
    const label = input.fileName ? `"${input.fileName}" ` : '';
    return {
      valid: false,
      error: `Tệp ${label}vượt quá giới hạn ${formatMediaBytes(maxBytes)}.`,
    };
  }

  if (
    resolvedType === MediaType.VIDEO &&
    rule.maxDurationSeconds !== undefined &&
    typeof input.duration === 'number' &&
    Number.isFinite(input.duration) &&
    input.duration > rule.maxDurationSeconds
  ) {
    const label = input.fileName ? `"${input.fileName}" ` : '';
    return {
      valid: false,
      error: `Video ${label}vượt quá thời lượng tối đa ${rule.maxDurationSeconds} giây.`,
    };
  }

  return { valid: true };
};

export const validateMediaBatch = (
  purpose: MediaPurpose,
  files: Omit<MediaValidationInput, 'purpose'>[]
): MediaValidationResult => {
  const rule = MEDIA_PURPOSE_LIMITS[purpose];
  if (
    rule?.maxFilesPerBatch !== undefined &&
    files.length > rule.maxFilesPerBatch
  ) {
    return {
      valid: false,
      error: `Chỉ được tải lên tối đa ${rule.maxFilesPerBatch} tệp mỗi lần.`,
    };
  }

  for (const file of files) {
    const result = validateMediaFile({ ...file, purpose });
    if (!result.valid) {
      return result;
    }
  }

  return { valid: true };
};

const extractCloudinaryErrorFromText = (text: string): string | undefined => {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{')) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(trimmed) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === 'object' && parsed.error?.message) {
      return parsed.error.message;
    }
    if (typeof parsed.error === 'string') {
      return parsed.error;
    }
    if (typeof parsed.message === 'string') {
      return parsed.message;
    }
  } catch {
    return undefined;
  }
  return undefined;
};

const isTechnicalHttpError = (message: string): boolean => {
  const lower = message.toLowerCase();
  return (
    lower.startsWith('request failed with status code') ||
    lower === 'network error' ||
    lower.includes('econnrefused') ||
    lower.includes('timeout of ')
  );
};

/**
 * Map backend/Cloudinary/upload errors (especially HTTP 429 rate-limit / daily quota
 * and HTTP 403 admin-only errors) into user-friendly Vietnamese messages.
 */
export const getMediaUploadErrorMessage = (error: unknown): string => {
  if (error && typeof error === 'object') {
    const axiosLike = error as {
      response?: {
        status?: number;
        data?: {
          message?: string | string[];
          error?: string | { message?: string };
        };
      };
      status?: number;
      message?: string;
    };

    const status = axiosLike.response?.status ?? axiosLike.status;
    const responseData = axiosLike.response?.data;
    const cloudinaryMsg =
      typeof responseData?.error === 'object'
        ? responseData.error?.message
        : undefined;
    const nestMsg = Array.isArray(responseData?.message)
      ? responseData.message.join(', ')
      : responseData?.message;
    const parsedFromMessage =
      typeof axiosLike.message === 'string'
        ? extractCloudinaryErrorFromText(axiosLike.message)
        : undefined;

    const rawMsg =
      cloudinaryMsg || nestMsg || parsedFromMessage || axiosLike.message || '';

    if (status === 429) {
      const lower = rawMsg.toLowerCase();
      if (lower.includes('daily') || lower.includes('quota')) {
        return 'Bạn đã vượt quá hạn mức tải lên 200MB trong ngày. Vui lòng thử lại vào ngày mai.';
      }
      return 'Bạn đang tải lên quá nhanh (giới hạn 30 tệp/phút). Vui lòng chờ một lát rồi thử lại.';
    }

    if (status === 403) {
      return rawMsg && !isTechnicalHttpError(rawMsg)
        ? rawMsg
        : 'Bạn không có quyền tải lên loại tệp này.';
    }

    if (rawMsg && !isTechnicalHttpError(rawMsg)) {
      return rawMsg;
    }
  }

  if (error instanceof Error && error.message) {
    const parsed = extractCloudinaryErrorFromText(error.message);
    if (parsed) {
      return parsed;
    }
    if (!isTechnicalHttpError(error.message)) {
      return error.message;
    }
  }

  return 'Tải tệp lên thất bại. Vui lòng thử lại.';
};

/**
 * Best-effort cleanup of already-confirmed uploads when a batch fails partway
 * or when the subsequent entity creation/update API call fails.
 * Never throws so it won't mask the original error.
 */
export const abandonUploadedMediaBestEffort = async (
  publicIds: Array<string | undefined | null>,
  uploadService?: IUploadService | null
): Promise<void> => {
  const uniqueIds = Array.from(
    new Set(
      publicIds.filter(
        (id): id is string => typeof id === 'string' && id.trim().length > 0
      )
    )
  );

  if (uniqueIds.length === 0) {
    return;
  }

  // Backend /media/abandon accepts max 20 publicIds per request
  const chunks: string[][] = [];
  for (let i = 0; i < uniqueIds.length; i += 20) {
    chunks.push(uniqueIds.slice(i, i + 20));
  }

  for (const chunk of chunks) {
    try {
      if (uploadService?.abandonFiles) {
        await uploadService.abandonFiles(chunk);
      } else {
        await mediaService.abandonUploads({ publicIds: chunk });
      }
    } catch (err) {
      console.warn('[Media] Best-effort abandon failed:', err);
    }
  }
};

export const extractPublicIdsFromUploadResults = (
  results: Array<Pick<UploadResult, 'publicId'> | undefined | null>
): string[] =>
  results
    .map((item) => item?.publicId)
    .filter((id): id is string => typeof id === 'string' && id.length > 0);
