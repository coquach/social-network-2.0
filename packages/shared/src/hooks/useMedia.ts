/**
 * Media-related React Query Hooks
 */

import { useMutation } from '@tanstack/react-query';
import { mediaService } from '../api/services/media.service';
import type {
  CreateDownloadUrlRequest,
  DownloadUrlResponse,
} from '../types/media.types';

/**
 * Request a short-lived signed download URL for an authenticated raw chat file
 */
export const useMediaDownloadUrl = () => {
  return useMutation<DownloadUrlResponse, Error, CreateDownloadUrlRequest>({
    mutationFn: (input) => mediaService.createDownloadUrl(input),
  });
};
