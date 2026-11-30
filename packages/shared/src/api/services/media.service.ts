/**
 * Media Service
 * Platform-agnostic API calls for the unified signed media upload architecture
 */

import { getApiClient } from '../client';
import type {
  AbandonMediaUploadRequest,
  AbandonMediaUploadResponse,
  ConfirmMediaUploadRequest,
  CreateDownloadUrlRequest,
  CreateUploadSignatureRequest,
  DownloadUrlResponse,
  MediaRecordDTO,
  UploadSignatureResponse,
} from '../../types/media.types';

export const mediaService = {
  /**
   * Request a signed Cloudinary upload ticket from the backend
   */
  async createUploadSignature(
    data: CreateUploadSignatureRequest
  ): Promise<UploadSignatureResponse> {
    return getApiClient().post<UploadSignatureResponse>(
      '/media/upload-signature',
      data
    );
  },

  /**
   * Confirm a completed Cloudinary direct upload with the backend
   */
  async confirmUpload(
    data: ConfirmMediaUploadRequest
  ): Promise<MediaRecordDTO> {
    return getApiClient().post<MediaRecordDTO>('/media/confirm', data);
  },

  /**
   * Abandon / clean up uploaded media that was never attached to an entity
   */
  async abandonUploads(
    data: AbandonMediaUploadRequest
  ): Promise<AbandonMediaUploadResponse> {
    return getApiClient().post<AbandonMediaUploadResponse>(
      '/media/abandon',
      data
    );
  },

  /**
   * Request a short-lived signed download URL for authenticated raw chat files
   */
  async createDownloadUrl(
    data: CreateDownloadUrlRequest
  ): Promise<DownloadUrlResponse> {
    return getApiClient().post<DownloadUrlResponse>(
      '/media/download-url',
      data
    );
  },
};
