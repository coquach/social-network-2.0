'use client';

import { useRef } from 'react';
import { ImageIcon, VideoIcon } from '@/lib/icons';
import { MediaType } from '@repo/shared';
import { toast } from 'sonner';
import { useCreatePostContext } from './context';

/**
 * MediaUpload - File input buttons for images and videos
 */
export const CreatePostMediaUpload = () => {
  const { setMedia, maxMedia } = useCreatePostContext();
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = (files: File[], type: MediaType) => {
    const mapped = files.map((file) => ({ file, type }));
    setMedia((prev) => {
      const total = prev.length + mapped.length;
      if (total > maxMedia) {
        toast.error(`Bạn không thể tải nhiều hơn ${maxMedia} tệp.`);
        return prev;
      }
      return [...prev, ...mapped];
    });
  };

  return (
    <div className="flex items-center gap-3">
      {/* Images */}
      <button
        type="button"
        onClick={() => imageInputRef.current?.click()}
        className="h-9 w-9 rounded-full border border-gray-200 bg-white hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700/80 flex items-center justify-center cursor-pointer transition"
        title="Ảnh"
        aria-label="Tải lên ảnh"
      >
        <ImageIcon className="size-5 text-gray-600 dark:text-slate-300" />
      </button>
      <input
        ref={imageInputRef}
        data-testid="post-image-input"
        type="file"
        accept="image/*"
        hidden
        multiple
        onChange={(e) => {
          if (!e.target.files) return;
          handleFiles(Array.from(e.target.files), MediaType.IMAGE);
          e.target.value = '';
        }}
      />

      {/* Videos */}
      <button
        type="button"
        onClick={() => videoInputRef.current?.click()}
        className="h-9 w-9 rounded-full border border-gray-200 bg-white hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700/80 flex items-center justify-center cursor-pointer transition"
        title="Video"
        aria-label="Tải lên video"
      >
        <VideoIcon className="size-5 text-gray-600 dark:text-slate-300" />
      </button>
      <input
        ref={videoInputRef}
        data-testid="post-video-input"
        type="file"
        accept="video/*"
        hidden
        multiple
        onChange={(e) => {
          if (!e.target.files) return;
          handleFiles(Array.from(e.target.files), MediaType.VIDEO);
          e.target.value = '';
        }}
      />
    </div>
  );
};
