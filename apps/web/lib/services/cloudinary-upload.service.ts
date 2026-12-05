/**
 * Unified Signed Cloudinary Upload Service (Web)
 * Thin browser adapter over `@repo/shared`'s `executeSignedCloudinaryUpload`:
 * handles Canvas image compression, `<video>`/`<audio>` duration extraction,
 * and Axios multipart upload with progress reporting.
 */

import axios from 'axios';
import type {
  CloudinaryUploadPayload,
  IUploadService,
  UploadBatchOptions,
  UploadOptions,
  UploadResult,
  UploadableFile,
} from '@repo/shared';
import {
  MediaType,
  executeSignedCloudinaryUpload,
  inferPurposeFromFolder,
  mediaService,
  uploadFilesInChunks,
} from '@repo/shared';
import { compressImageFileForPurpose } from '@/lib/utils/image-compression';
import { extractBrowserMediaDurationSeconds } from '@/lib/utils/video-metadata';

const inferFallbackMimeType = (file: File, type: MediaType): string => {
  if (file.type && file.type.trim().length > 0) {
    return file.type;
  }
  switch (type) {
    case MediaType.IMAGE:
      return 'image/jpeg';
    case MediaType.VIDEO:
      return 'video/mp4';
    case MediaType.AUDIO:
      return 'audio/mpeg';
    case MediaType.FILE:
    default:
      return 'application/octet-stream';
  }
};

export class CloudinaryUploadService implements IUploadService {
  async uploadFile(
    uploadableFile: UploadableFile<File>,
    options?: UploadOptions
  ): Promise<UploadResult> {
    const { type } = uploadableFile;
    const purpose =
      options?.purpose ?? inferPurposeFromFolder(options?.folder, type);

    const preparedFile =
      type === MediaType.IMAGE && !options?.skipCompression
        ? await compressImageFileForPurpose(uploadableFile.file, purpose)
        : uploadableFile.file;

    const mimeType = inferFallbackMimeType(preparedFile, type);
    const fileName = preparedFile.name || `upload-${Date.now()}`;

    let duration = options?.duration ?? uploadableFile.duration;
    if (duration === undefined && type === MediaType.VIDEO) {
      duration = await extractBrowserMediaDurationSeconds(preparedFile, 'video');
    } else if (duration === undefined && type === MediaType.AUDIO) {
      duration = await extractBrowserMediaDurationSeconds(preparedFile, 'audio');
    }

    return executeSignedCloudinaryUpload(
      {
        type,
        fileName,
        mimeType,
        size: preparedFile.size,
        duration,
      },
      { ...options, purpose },
      async (ticket, signal) => {
        const formData = new FormData();
        formData.append('file', preparedFile, fileName);
        formData.append('api_key', ticket.apiKey);
        formData.append('timestamp', String(ticket.timestamp));
        formData.append('signature', ticket.signature);
        formData.append('public_id', ticket.publicId);
        formData.append('type', ticket.type);
        formData.append('overwrite', String(ticket.overwrite));

        const response = await axios.post<CloudinaryUploadPayload>(
          `https://api.cloudinary.com/v1_1/${ticket.cloudName}/${ticket.resourceType}/upload`,
          formData,
          {
            signal,
            onUploadProgress: (progressEvent) => {
              if (options?.onProgress && progressEvent.total) {
                const progress = Math.min(
                  95,
                  (progressEvent.loaded / progressEvent.total) * 95
                );
                options.onProgress(progress);
              }
            },
          }
        );

        return response.data;
      }
    );
  }

  async uploadMultiple(
    files: UploadableFile<File>[],
    options?: UploadBatchOptions
  ): Promise<UploadResult[]> {
    return uploadFilesInChunks(
      (file, uploadOptions) =>
        this.uploadFile(file as UploadableFile<File>, uploadOptions),
      files,
      options
    );
  }

  async deleteFile(publicId: string): Promise<void> {
    await this.abandonFiles([publicId]);
  }

  async abandonFiles(publicIds: string[]): Promise<void> {
    if (!publicIds.length) return;
    await mediaService.abandonUploads({ publicIds });
  }
}

export function createCloudinaryUploadService(): IUploadService {
  return new CloudinaryUploadService();
}
