import assert from 'node:assert/strict';
import test from 'node:test';
import { MediaPurpose, MediaType } from '../dist/types/index.mjs';
import {
  abandonUploadedMediaBestEffort,
  getMediaUploadErrorMessage,
  inferPurposeFromFolder,
  isSafeExternalUrl,
  normalizeMimeType,
  uploadFilesInChunks,
  validateMediaBatch,
  validateMediaFile,
} from '../dist/utils/index.mjs';

test('normalizeMimeType strips codec parameters and lowercases', () => {
  assert.equal(normalizeMimeType('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(normalizeMimeType('  IMAGE/JPEG ; charset=utf-8 '), 'image/jpeg');
  assert.equal(normalizeMimeType(undefined), undefined);
});

test('validateMediaFile accepts parameterized audio/webm;codecs=opus for CHAT_MEDIA', () => {
  const result = validateMediaFile({
    purpose: MediaPurpose.CHAT_MEDIA,
    fileName: 'voice.webm',
    mimeType: 'audio/webm;codecs=opus',
    size: 512 * 1024,
    mediaType: MediaType.AUDIO,
  });
  assert.equal(result.valid, true);
});

test('validateMediaFile enforces purpose size, MIME, and video duration limits', () => {
  const tooBigCover = validateMediaFile({
    purpose: MediaPurpose.USER_COVER,
    fileName: 'cover.jpg',
    mimeType: 'image/jpeg',
    size: 3 * 1024 * 1024,
    mediaType: MediaType.IMAGE,
  });
  assert.equal(tooBigCover.valid, false);
  assert.match(tooBigCover.error, /2MB/);

  const badMime = validateMediaFile({
    purpose: MediaPurpose.POST_MEDIA,
    fileName: 'malware.exe',
    mimeType: 'application/x-msdownload',
    size: 1024,
    mediaType: MediaType.FILE,
  });
  assert.equal(badMime.valid, false);

  const tooLongVideo = validateMediaFile({
    purpose: MediaPurpose.POST_MEDIA,
    fileName: 'clip.mp4',
    mimeType: 'video/mp4',
    size: 2 * 1024 * 1024,
    mediaType: MediaType.VIDEO,
    duration: 61,
  });
  assert.equal(tooLongVideo.valid, false);
  assert.match(tooLongVideo.error, /60/);
});

test('validateMediaBatch enforces maxFilesPerBatch', () => {
  const files = Array.from({ length: 7 }, (_, i) => ({
    fileName: `img-${i}.jpg`,
    mimeType: 'image/jpeg',
    size: 100_000,
    mediaType: MediaType.IMAGE,
  }));
  const res = validateMediaBatch(MediaPurpose.POST_MEDIA, files);
  assert.equal(res.valid, false);
  assert.match(res.error, /6/);
});

test('isSafeExternalUrl allows http/https and rejects javascript/file/custom schemes', () => {
  assert.equal(isSafeExternalUrl('https://res.cloudinary.com/demo/raw/upload/a.pdf'), true);
  assert.equal(isSafeExternalUrl('http://localhost:4000/file.pdf'), true);
  assert.equal(isSafeExternalUrl('javascript:alert(1)'), false);
  assert.equal(isSafeExternalUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeExternalUrl(''), false);
});

test('inferPurposeFromFolder maps legacy folder hints accurately', () => {
  assert.equal(inferPurposeFromFolder('users/covers', MediaType.IMAGE), MediaPurpose.USER_COVER);
  assert.equal(inferPurposeFromFolder('groups/123/avatars', MediaType.IMAGE), MediaPurpose.GROUP_COVER);
  assert.equal(inferPurposeFromFolder('conversations/abc/avatars', MediaType.IMAGE), MediaPurpose.GROUP_COVER);
  assert.equal(inferPurposeFromFolder('conversations/abc/messages', MediaType.FILE), MediaPurpose.CHAT_MEDIA);
  assert.equal(inferPurposeFromFolder('post/1/comments', MediaType.IMAGE), MediaPurpose.COMMENT_MEDIA);
  assert.equal(inferPurposeFromFolder('music/tracks', MediaType.AUDIO), MediaPurpose.MUSIC_AUDIO);
});

test('getMediaUploadErrorMessage maps 429 rate-limit, 429 daily quota, and Cloudinary JSON errors', () => {
  const dailyQuota = getMediaUploadErrorMessage({
    response: { status: 429, data: { message: 'Daily media upload byte quota exceeded.' } },
  });
  assert.match(dailyQuota, /200MB/);

  const rateLimit = getMediaUploadErrorMessage({
    response: { status: 429, data: { message: 'Too many upload signature requests.' } },
  });
  assert.match(rateLimit, /30/);

  const cldJsonText = getMediaUploadErrorMessage(
    new Error('{"error":{"message":"Invalid signature"}}'),
  );
  assert.equal(cldJsonText, 'Invalid signature');

  const axiosGeneric = getMediaUploadErrorMessage({
    response: { status: 500, data: {} },
    message: 'Request failed with status code 500',
  });
  assert.match(axiosGeneric, /Tải tệp lên thất bại/);
});

test('abandonUploadedMediaBestEffort deduplicates and chunks by 20 without throwing', async () => {
  const batches = [];
  const mockUploadService = {
    uploadFile: async () => {
      throw new Error('unused');
    },
    uploadMultiple: async () => {
      throw new Error('unused');
    },
    abandonFiles: async (ids) => {
      batches.push(ids);
    },
  };

  const ids = Array.from({ length: 25 }, (_, i) => `pub-${i}`);
  ids.push('pub-0', '', null, undefined);

  await abandonUploadedMediaBestEffort(ids, mockUploadService);
  assert.equal(batches.length, 2);
  assert.equal(batches[0].length, 20);
  assert.equal(batches[1].length, 5);
});

test('uploadFilesInChunks enforces maxFilesPerBatch before invoking uploadFile', async () => {
  let called = 0;
  const files = Array.from({ length: 7 }, (_, i) => ({
    file: { name: `f-${i}.jpg` },
    type: MediaType.IMAGE,
  }));

  await assert.rejects(
    () =>
      uploadFilesInChunks(
        async () => {
          called += 1;
          return { url: 'https://example.com/a.jpg', type: MediaType.IMAGE };
        },
        files,
        { purpose: MediaPurpose.POST_MEDIA },
      ),
    /6/,
  );
  assert.equal(called, 0);
});

test('uploadFilesInChunks aborts sibling workers on failure and waits for settlement', async () => {
  let siblingSawAbort = false;
  const files = [
    { file: { name: 'ok.jpg' }, type: MediaType.IMAGE },
    { file: { name: 'fail.jpg' }, type: MediaType.IMAGE },
    { file: { name: 'slow.jpg' }, type: MediaType.IMAGE },
  ];

  await assert.rejects(
    () =>
      uploadFilesInChunks(
        async (item, options) => {
          const name = item.file.name;
          if (name === 'fail.jpg') {
            throw new Error('boom');
          }
          if (name === 'slow.jpg') {
            await new Promise((resolve) => setTimeout(resolve, 30));
            siblingSawAbort = Boolean(options?.signal?.aborted);
            throw new Error('aborted');
          }
          return { url: 'https://example.com/ok.jpg', type: MediaType.IMAGE };
        },
        files,
        { concurrency: 3, chunkSize: 3 },
      ),
    /boom/,
  );

  assert.equal(siblingSawAbort, true);
});

test('uploadFilesInChunks rejects with AbortError when external signal is already aborted', async () => {
  const controller = new AbortController();
  controller.abort();
  let called = 0;

  await assert.rejects(
    () =>
      uploadFilesInChunks(
        async () => {
          called += 1;
          return { url: 'https://example.com/a.jpg', type: MediaType.IMAGE };
        },
        [{ file: { name: 'a.jpg' }, type: MediaType.IMAGE }],
        { signal: controller.signal },
      ),
    (err) => err instanceof Error && err.name === 'AbortError',
  );
  assert.equal(called, 0);
});
