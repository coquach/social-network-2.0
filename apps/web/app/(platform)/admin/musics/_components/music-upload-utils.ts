'use client';

import {
  MediaPurpose,
  MediaType,
  type MediaDTO,
} from '@repo/shared';
import { createCloudinaryUploadService } from '@/lib/services/cloudinary-upload.service';
import { extractBrowserMediaDurationSeconds } from '@/lib/utils/video-metadata';

export type MusicUploadTarget = 'audio' | 'image';

export type UploadProgressCallback = (progress: number) => void;

export type UploadedMusicAsset = Omit<MediaDTO, 'publicId'> & {
  publicId: string;
  type: MediaType;
  duration?: number;
};

const uploadService = createCloudinaryUploadService();

export const uploadMusicAsset = async ({
  file,
  target,
  folder,
  signal,
  onProgress,
}: {
  file: File;
  target: MusicUploadTarget;
  folder: string;
  publicId?: string;
  signal?: AbortSignal;
  onProgress?: UploadProgressCallback;
}): Promise<UploadedMusicAsset> => {
  const isAudio = target === 'audio';
  const duration = isAudio
    ? await extractBrowserMediaDurationSeconds(file, 'audio')
    : undefined;

  const result = await uploadService.uploadFile(
    {
      file,
      type: isAudio ? MediaType.AUDIO : MediaType.IMAGE,
      duration,
    },
    {
      purpose: isAudio ? MediaPurpose.MUSIC_AUDIO : MediaPurpose.MUSIC_COVER,
      folder,
      signal,
      onProgress,
    }
  );

  if (!result.publicId) {
    throw new Error('Không nhận được publicId sau khi tải tệp nhạc.');
  }

  return {
    url: result.url,
    publicId: result.publicId,
    type: isAudio ? MediaType.AUDIO : MediaType.IMAGE,
    duration: result.duration ?? duration,
  };
};
