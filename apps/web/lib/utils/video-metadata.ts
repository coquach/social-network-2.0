/**
 * Browser Media Metadata Helpers (Web)
 * Extracts video/audio duration in whole seconds with graceful fallback.
 */

export const extractBrowserMediaDurationSeconds = (
  file: File,
  kind: 'video' | 'audio'
): Promise<number | undefined> => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(undefined);
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const element = document.createElement(kind);
    let settled = false;

    const finish = (duration?: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(objectUrl);
      element.removeAttribute('src');
      element.load();
      resolve(duration);
    };

    const timer = setTimeout(() => finish(undefined), 4000);

    element.preload = 'metadata';
    element.onloadedmetadata = () => {
      const rawDuration = element.duration;
      if (Number.isFinite(rawDuration) && rawDuration >= 0) {
        finish(Math.round(rawDuration));
      } else {
        finish(undefined);
      }
    };
    element.onerror = () => finish(undefined);
    element.src = objectUrl;
  });
};
