import { mediaService } from '../api/services/media.service';
import { MediaType } from '../types/enums';
import {
  MEDIA_PURPOSE_LIMITS,
  type UploadSignatureResponse,
} from '../types/media.types';
import type {
  IUploadService,
  UploadBatchOptions,
  UploadOptions,
  UploadResult,
  UploadableFile,
} from '../types/upload.types';
import {
  abandonUploadedMediaBestEffort,
  extractPublicIdsFromUploadResults,
  getMediaUploadErrorMessage,
  inferPurposeFromFolder,
  normalizeMimeType,
  validateMediaFile,
} from './media-validation';

const DEFAULT_UPLOAD_CONCURRENCY = 3;
const DEFAULT_UPLOAD_CHUNK_SIZE = 6;
const HEAVY_MEDIA_CONCURRENCY = 2;
const HEAVY_MEDIA_CHUNK_SIZE = 2;
const MIXED_MEDIA_CHUNK_SIZE = 4;

const clampPositiveInteger = (
  value: number | undefined,
  fallback: number,
): number => {
  if (!Number.isFinite(value)) {
    return fallback;
  }

  return Math.max(1, Math.floor(value as number));
};

export const getRecommendedUploadBatchOptions = (
  files: UploadableFile[],
  options: UploadBatchOptions = {},
): UploadBatchOptions => {
  const hasHeavyMedia = files.some(
    (file) => file.type === MediaType.VIDEO || file.type === MediaType.FILE,
  );
  const hasNonImageMedia = files.some((file) => file.type !== MediaType.IMAGE);

  const fallbackConcurrency = hasHeavyMedia
    ? HEAVY_MEDIA_CONCURRENCY
    : DEFAULT_UPLOAD_CONCURRENCY;
  const fallbackChunkSize = hasHeavyMedia
    ? HEAVY_MEDIA_CHUNK_SIZE
    : hasNonImageMedia
      ? MIXED_MEDIA_CHUNK_SIZE
      : DEFAULT_UPLOAD_CHUNK_SIZE;

  const concurrency = clampPositiveInteger(
    options.concurrency,
    fallbackConcurrency,
  );
  const chunkSize = Math.max(
    concurrency,
    clampPositiveInteger(options.chunkSize, fallbackChunkSize),
  );

  return {
    ...options,
    concurrency,
    chunkSize,
  };
};

export interface CloudinaryUploadPayload {
  public_id: string;
  version: number | string;
  signature: string;
  secure_url?: string;
  url?: string;
  bytes?: number | string;
  width?: number | string;
  height?: number | string;
  duration?: number | string;
  format?: string;
}

export interface PreparedSignedUploadInput {
  type: MediaType;
  fileName: string;
  mimeType: string;
  size: number;
  duration?: number;
}

const createAbortError = (): Error => {
  const err = new Error('Upload aborted');
  err.name = 'AbortError';
  return err;
};

const isAbortOrCancelError = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const err = error as { name?: string; code?: string };
  return (
    err.name === 'AbortError' ||
    err.name === 'CanceledError' ||
    err.code === 'ERR_CANCELED'
  );
};

/**
 * Shared 3-step signed Cloudinary upload pipeline used by both Web and Native:
 * 1. Validate against MEDIA_PURPOSE_LIMITS
 * 2. POST /media/upload-signature
 * 3. Platform-specific direct Cloudinary upload
 * 4. POST /media/confirm -> UploadResult
 * Automatically abandons the ticket publicId best-effort if upload/confirm fails.
 */
export const executeSignedCloudinaryUpload = async (
  prepared: PreparedSignedUploadInput,
  options: UploadOptions | undefined,
  uploadToCloudinary: (
    ticket: UploadSignatureResponse,
    signal?: AbortSignal,
  ) => Promise<CloudinaryUploadPayload>,
): Promise<UploadResult> => {
  if (options?.signal?.aborted) {
    throw createAbortError();
  }

  const purpose =
    options?.purpose ?? inferPurposeFromFolder(options?.folder, prepared.type);
  const cleanMimeType = normalizeMimeType(prepared.mimeType) || prepared.mimeType;
  const roundedDuration =
    typeof prepared.duration === 'number' && Number.isFinite(prepared.duration)
      ? Math.round(prepared.duration)
      : undefined;

  const validation = validateMediaFile({
    purpose,
    fileName: prepared.fileName,
    mimeType: cleanMimeType,
    size: prepared.size,
    mediaType: prepared.type,
    duration: roundedDuration,
  });

  if (!validation.valid) {
    throw new Error(validation.error || 'Tệp không hợp lệ.');
  }

  let ticketPublicId: string | undefined;

  try {
    const ticket = await mediaService.createUploadSignature({
      purpose,
      fileName: prepared.fileName,
      mimeType: cleanMimeType,
      size: prepared.size,
      duration:
        prepared.type === MediaType.VIDEO ? roundedDuration : undefined,
      visibility: options?.visibility,
    });
    ticketPublicId = ticket.publicId;

    if (options?.signal?.aborted) {
      throw createAbortError();
    }

    const cld = await uploadToCloudinary(ticket, options?.signal);

    if (options?.signal?.aborted) {
      throw createAbortError();
    }

    const parsedCldDuration =
      cld.duration !== undefined &&
      cld.duration !== null &&
      Number.isFinite(Number(cld.duration))
        ? Math.round(Number(cld.duration))
        : roundedDuration;

    const confirmed = await mediaService.confirmUpload({
      publicId: cld.public_id,
      version: Number(cld.version),
      signature: cld.signature,
      secureUrl: cld.secure_url,
      url: cld.url,
      bytes: Number(cld.bytes ?? prepared.size),
      width: cld.width ? Math.round(Number(cld.width)) : undefined,
      height: cld.height ? Math.round(Number(cld.height)) : undefined,
      duration: parsedCldDuration,
      format: cld.format,
      fileName: prepared.fileName,
      mimeType: cleanMimeType,
    });

    options?.onProgress?.(100);

    return {
      url: confirmed.url,
      type: confirmed.type,
      publicId: confirmed.publicId,
      resourceType: confirmed.resourceType,
      visibility: confirmed.visibility,
      purpose: confirmed.purpose,
      status: confirmed.status,
      thumbnailUrl: confirmed.thumbnailUrl,
      mimeType: confirmed.mimeType || cleanMimeType,
      fileName: confirmed.fileName || prepared.fileName,
      width: confirmed.width,
      height: confirmed.height,
      duration: confirmed.duration ?? roundedDuration,
      size: confirmed.size ?? prepared.size,
    };
  } catch (error) {
    if (ticketPublicId) {
      await abandonUploadedMediaBestEffort([ticketPublicId]);
    }
    if (isAbortOrCancelError(error) || options?.signal?.aborted) {
      throw isAbortOrCancelError(error) ? error : createAbortError();
    }
    throw new Error(getMediaUploadErrorMessage(error));
  }
};

export const uploadFilesInChunks = async (
  uploadFile: (
    file: UploadableFile,
    options?: UploadOptions,
  ) => Promise<UploadResult>,
  files: UploadableFile[],
  options: UploadBatchOptions = {},
): Promise<UploadResult[]> => {
  if (files.length === 0) {
    return [];
  }

  // Enforce batch count limit early before requesting any signatures
  if (options.purpose) {
    const rule = MEDIA_PURPOSE_LIMITS[options.purpose];
    if (
      rule?.maxFilesPerBatch !== undefined &&
      files.length > rule.maxFilesPerBatch
    ) {
      throw new Error(
        `Chỉ được tải lên tối đa ${rule.maxFilesPerBatch} tệp mỗi lần.`,
      );
    }
  }

  const resolvedOptions = getRecommendedUploadBatchOptions(files, options);
  const { concurrency, chunkSize, onProgress, signal: externalSignal, ...uploadOptions } =
    resolvedOptions;
  const safeConcurrency = clampPositiveInteger(
    concurrency,
    DEFAULT_UPLOAD_CONCURRENCY,
  );
  const safeChunkSize = Math.max(
    safeConcurrency,
    clampPositiveInteger(chunkSize, DEFAULT_UPLOAD_CHUNK_SIZE),
  );
  const progressByFile = new Array(files.length).fill(0);
  const emitProgress = () => {
    if (!onProgress) {
      return;
    }

    const totalProgress =
      progressByFile.reduce((sum, progress) => sum + progress, 0) / files.length;
    onProgress(totalProgress);
  };

  // Internal AbortController linked to externalSignal so any worker failure
  // cancels sibling in-flight uploads and waits for all to settle before abandon.
  const batchController = new AbortController();
  const handleExternalAbort = () => batchController.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      batchController.abort();
    } else {
      externalSignal.addEventListener('abort', handleExternalAbort, { once: true });
    }
  }

  const results = new Array<UploadResult>(files.length);
  const completedResults: UploadResult[] = [];
  let firstError: unknown = null;

  try {
    for (
      let chunkStartIndex = 0;
      chunkStartIndex < files.length;
      chunkStartIndex += safeChunkSize
    ) {
      if (firstError !== null) {
        break;
      }

      const chunkEntries = files
        .slice(chunkStartIndex, chunkStartIndex + safeChunkSize)
        .map((file, chunkOffset) => ({
          file,
          absoluteIndex: chunkStartIndex + chunkOffset,
        }));

      let nextIndex = 0;
      const workerCount = Math.min(safeConcurrency, chunkEntries.length);

      const runWorker = async () => {
        while (nextIndex < chunkEntries.length && !batchController.signal.aborted) {
          const entry = chunkEntries[nextIndex];
          nextIndex += 1;

          const fileOptions: UploadOptions = {
            ...uploadOptions,
            signal: batchController.signal,
            onProgress: onProgress
              ? (progress) => {
                  progressByFile[entry.absoluteIndex] = progress;
                  emitProgress();
                }
              : undefined,
          };

          try {
            const result = await uploadFile(entry.file, fileOptions);
            completedResults.push(result);
            results[entry.absoluteIndex] = result;
            progressByFile[entry.absoluteIndex] = 100;
            emitProgress();
          } catch (err) {
            if (firstError === null) {
              firstError = err;
              batchController.abort();
            }
          }
        }
      };

      await Promise.allSettled(
        Array.from({ length: workerCount }, () => runWorker()),
      );
    }

    if (firstError !== null || batchController.signal.aborted) {
      const publicIds = extractPublicIdsFromUploadResults(completedResults);
      if (publicIds.length > 0) {
        await abandonUploadedMediaBestEffort(publicIds);
      }
      throw firstError ?? createAbortError();
    }

    return results;
  } finally {
    if (externalSignal) {
      externalSignal.removeEventListener('abort', handleExternalAbort);
    }
  }
};

export const uploadMediaBatch = async (
  uploadService: IUploadService,
  files: UploadableFile[],
  options: UploadBatchOptions = {},
): Promise<UploadResult[]> => {
  const resolvedOptions = getRecommendedUploadBatchOptions(files, options);

  return uploadService.uploadMultiple(files, resolvedOptions);
};
