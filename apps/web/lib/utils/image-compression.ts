/**
 * Pure Canvas Image Compression Utility (Web)
 * Zero external dependencies. Compresses static images (JPEG/PNG/WebP)
 * before requesting a signed upload ticket from the backend.
 * Skips GIFs to preserve animation and skips already-compact files.
 */

import { MediaPurpose, MediaType, getMaxBytesForPurpose } from '@repo/shared';

const SKIP_COMPRESSION_THRESHOLD_BYTES = 1024 * 1024; // 1MB
const QUALITY_STEPS = [0.85, 0.7, 0.55] as const;

const COVER_PURPOSES = new Set<MediaPurpose>([
  MediaPurpose.USER_COVER,
  MediaPurpose.GROUP_COVER,
  MediaPurpose.MUSIC_COVER,
]);

const COMPRESSIBLE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const loadImageElement = (file: File): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode image for compression'));
    };
    img.src = objectUrl;
  });

const canvasToBlob = (
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> =>
  new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });

const replaceExtension = (fileName: string, nextExt: string): string => {
  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx <= 0) {
    return `${fileName}.${nextExt}`;
  }
  return `${fileName.slice(0, dotIdx)}.${nextExt}`;
};

/**
 * Compress a browser image File according to its MediaPurpose limits.
 * Returns the original File unchanged if it is not a compressible static image,
 * is already compact, or if compression fails/does not shrink the file.
 */
export const compressImageFileForPurpose = async (
  file: File,
  purpose?: MediaPurpose
): Promise<File> => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return file;
  }

  const normalizedMime = file.type.toLowerCase();
  if (!COMPRESSIBLE_MIME_TYPES.has(normalizedMime)) {
    return file;
  }

  const maxBytes = purpose
    ? getMaxBytesForPurpose(purpose, MediaType.IMAGE)
    : 5 * 1024 * 1024;

  // Skip compression if already under 1MB and under purpose limit
  if (file.size <= SKIP_COMPRESSION_THRESHOLD_BYTES && file.size <= maxBytes) {
    return file;
  }

  const maxDimension =
    purpose && COVER_PURPOSES.has(purpose) ? 1920 : 2048;

  try {
    const img = await loadImageElement(file);
    let targetWidth = img.naturalWidth || img.width;
    let targetHeight = img.naturalHeight || img.height;

    if (!targetWidth || !targetHeight) {
      return file;
    }

    const longestEdge = Math.max(targetWidth, targetHeight);
    if (longestEdge > maxDimension) {
      const scale = maxDimension / longestEdge;
      targetWidth = Math.max(1, Math.round(targetWidth * scale));
      targetHeight = Math.max(1, Math.round(targetHeight * scale));
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    try {
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return file;
      }
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      // Prefer WebP for WebP/PNG (preserves transparency while shrinking heavily),
      // otherwise JPEG for photos.
      const outputMime =
        normalizedMime === 'image/webp' || normalizedMime === 'image/png'
          ? 'image/webp'
          : 'image/jpeg';

      let bestBlob: Blob | null = null;

      for (const quality of QUALITY_STEPS) {
        const blob = await canvasToBlob(canvas, outputMime, quality);
        if (!blob) {
          continue;
        }

        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
        }

        if (blob.size <= maxBytes) {
          break;
        }
      }

      if (!bestBlob || bestBlob.size >= file.size) {
        return file;
      }

      const actualMime = bestBlob.type || outputMime;
      const actualExt =
        actualMime === 'image/webp'
          ? 'webp'
          : actualMime === 'image/png'
            ? 'png'
            : 'jpg';

      return new File([bestBlob], replaceExtension(file.name, actualExt), {
        type: actualMime,
        lastModified: file.lastModified,
      });
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  } catch (error) {
    console.warn('[ImageCompression] Falling back to original file:', error);
    return file;
  }
};
