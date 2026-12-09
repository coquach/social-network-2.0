import { File as ExpoFile } from 'expo-file-system';
import type {
  CloudinaryUploadPayload,
  IUploadService,
  NativeUploadFileDescriptor,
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

const fallbackMimeTypeByMediaType: Record<MediaType, string> = {
  [MediaType.IMAGE]: 'image/jpeg',
  [MediaType.VIDEO]: 'video/mp4',
  [MediaType.AUDIO]: 'audio/m4a',
  [MediaType.FILE]: 'application/octet-stream',
};

const normalizeFile = (
  uploadableFile: UploadableFile<NativeUploadFileDescriptor>,
): { file: NativeUploadFileDescriptor; name: string; mimeType: string } => {
  const rawFile = uploadableFile.file;

  if (!rawFile?.uri) {
    throw new Error('Selected file is missing a local uri.');
  }

  const mimeType =
    rawFile.type?.trim() || fallbackMimeTypeByMediaType[uploadableFile.type];
  const name =
    rawFile.name?.trim() ||
    `upload-${Date.now()}.${mimeType.split('/')[1] ?? 'bin'}`;

  return {
    file: rawFile,
    name,
    mimeType,
  };
};

const ensureFileUri = (uri: string): string =>
  uri.startsWith('/') ? `file://${uri}` : uri;

const resolveSizeViaExpoFileSystem = (uri: string): number | null => {
  try {
    const expoFile = new ExpoFile(ensureFileUri(uri));
    if (expoFile.exists && typeof expoFile.size === 'number' && expoFile.size > 0) {
      return Math.round(expoFile.size);
    }
  } catch (error) {
    console.warn('[NativeUpload] Failed to resolve file size via expo-file-system:', error);
  }
  return null;
};

const resolveSizeViaXhr = (uri: string): Promise<number | null> =>
  new Promise((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', uri, true);
      xhr.responseType = 'blob';
      xhr.onload = () => {
        const blob = xhr.response as { size?: number } | null;
        if (blob && typeof blob.size === 'number' && blob.size > 0) {
          resolve(Math.round(blob.size));
        } else {
          resolve(null);
        }
      };
      xhr.onerror = () => resolve(null);
      xhr.send(null);
    } catch {
      resolve(null);
    }
  });

const resolveNativeFileSize = async (
  file: NativeUploadFileDescriptor,
): Promise<number> => {
  if (
    typeof file.size === 'number' &&
    Number.isFinite(file.size) &&
    file.size > 0
  ) {
    return Math.round(file.size);
  }

  const normalizedUri = ensureFileUri(file.uri);

  const fsSize = resolveSizeViaExpoFileSystem(normalizedUri);
  if (fsSize && fsSize > 0) {
    return fsSize;
  }

  try {
    const response = await fetch(normalizedUri);
    const blob = await response.blob();
    if (blob.size > 0) {
      return blob.size;
    }
  } catch (error) {
    console.warn('[NativeUpload] Failed to resolve file size via fetch:', error);
  }

  const xhrSize = await resolveSizeViaXhr(normalizedUri);
  if (xhrSize && xhrSize > 0) {
    return xhrSize;
  }

  throw new Error(
    'Không thể xác định dung lượng tệp. Vui lòng chọn lại tệp khác.',
  );
};

export class NativeCloudinaryUploadService implements IUploadService {
  async uploadFile(
    uploadableFile: UploadableFile,
    options?: UploadOptions,
  ): Promise<UploadResult> {
    const { file, name, mimeType } = normalizeFile(
      uploadableFile as UploadableFile<NativeUploadFileDescriptor>,
    );
    const purpose =
      options?.purpose ??
      inferPurposeFromFolder(options?.folder, uploadableFile.type);
    const size = await resolveNativeFileSize(file);
    const duration =
      options?.duration ?? uploadableFile.duration ?? file.duration;

    return executeSignedCloudinaryUpload(
      {
        type: uploadableFile.type,
        fileName: name,
        mimeType,
        size,
        duration,
      },
      { ...options, purpose },
      async (ticket, signal) => {
        const formData = new FormData();
        formData.append('file', {
          uri: ensureFileUri(file.uri),
          name,
          type: mimeType,
        } as any);
        formData.append('api_key', ticket.apiKey);
        formData.append('timestamp', String(ticket.timestamp));
        formData.append('signature', ticket.signature);
        formData.append('public_id', ticket.publicId);
        formData.append('type', ticket.type);
        formData.append('overwrite', String(ticket.overwrite));

        const response = await fetch(
          `https://api.cloudinary.com/v1_1/${ticket.cloudName}/${ticket.resourceType}/upload`,
          {
            method: 'POST',
            body: formData,
            signal,
          },
        );

        if (!response.ok) {
          const message = await response.text();
          throw new Error(message || 'Cloudinary upload failed.');
        }

        return (await response.json()) as CloudinaryUploadPayload;
      },
    );
  }

  async uploadMultiple(
    files: UploadableFile[],
    options?: UploadBatchOptions,
  ): Promise<UploadResult[]> {
    return uploadFilesInChunks(
      (file, uploadOptions) => this.uploadFile(file, uploadOptions),
      files,
      options,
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

export function createNativeCloudinaryUploadService(): IUploadService {
  return new NativeCloudinaryUploadService();
}
