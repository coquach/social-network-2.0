'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MediaDTO, MediaType } from '@repo/shared';

export function MediaCarousel({
  media,
  imageSizes = '(min-width: 1200px) 576px, (min-width: 1024px) 50vw, 100vw',
}: { media: MediaDTO[]; imageSizes?: string }) {
  const items = useMemo(() => media ?? [], [media]);
  const [idx, setIdx] = useState(0);

  const current = items[idx];

  if (!items.length) {
    return (
      <div className="h-[70vh] flex items-center justify-center text-gray-500">
        Không có ảnh 
      </div>
    );
  }

  const prev = () => setIdx((i) => (i - 1 + items.length) % items.length);
  const next = () => setIdx((i) => (i + 1) % items.length);

  return (
    <div className="flex h-full w-full min-h-0 min-w-0 flex-col">
      {/* Viewer */}
      <div className="relative flex-1 min-h-0 bg-transparent">
        {/* main */}
        <div className="absolute inset-0">
          {current.type === MediaType.IMAGE ? (
            <Image
              src={current.url}
              alt="media"
              fill
              sizes={imageSizes}
              className="object-contain"
            />
          ) : (
            <video
              src={current.url}
              className="h-full w-full object-contain"
              controls
              playsInline
              preload="metadata"
            />
          )}
        </div>

        {/* controls */}
        {items.length > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              className="absolute left-3 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-black/40 hover:bg-black/55 text-white flex items-center justify-center"
              aria-label="Previous"
            >
              <ChevronLeft />
            </button>
            <button
              type="button"
              onClick={next}
              className="absolute right-3 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-black/40 hover:bg-black/55 text-white flex items-center justify-center"
              aria-label="Next"
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>

      {items.length > 1 && (
        <div className="shrink-0 overflow-x-auto border-t border-border bg-card p-2">
          <div className="flex gap-2">
            {items.map((m, i) => (
              <button
                key={`${m.url}-${i}`}
                type="button"
                onClick={() => setIdx(i)}
                className={cn(
                  'relative size-16 shrink-0 overflow-hidden rounded-lg border',
                  i === idx
                    ? 'border-sky-500'
                    : 'border-border hover:border-muted-foreground'
                )}
                aria-label={`Media ${i + 1}`}
              >
                {m.type === MediaType.IMAGE ? (
                  <Image
                    src={m.url}
                    alt="thumb"
                    width={200}
                    height={200}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-black flex items-center justify-center">
                    <Play className="text-white" size={18} />
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
