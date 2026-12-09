'use client';

import { Users } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';

import { cn } from '@/lib/utils';

const GROUP_GRADIENT_PALETTES: readonly [string, string][] = [
  ['#0284c7', '#38bdf8'],
  ['#4f46e5', '#818cf8'],
  ['#059669', '#34d399'],
  ['#7c3aed', '#a78bfa'],
  ['#db2777', '#f472b6'],
  ['#d97706', '#fbbf24'],
  ['#0d9488', '#2dd4bf'],
  ['#2563eb', '#60a5fa'],
];

function getPaletteForSeed(seed?: string): [string, string] {
  if (!seed) return GROUP_GRADIENT_PALETTES[0]!;
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return GROUP_GRADIENT_PALETTES[hash % GROUP_GRADIENT_PALETTES.length]!;
}

function getGroupInitials(name?: string): string {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0]!.charAt(0).toUpperCase();
  return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase();
}

interface GroupCoverImageProps {
  uri?: string | null;
  groupId?: string;
  groupName?: string;
  className?: string;
  iconSize?: number;
}

/**
 * Renders a group's cover image with a deterministic gradient fallback
 * when `uri` is missing or fails to load.
 */
export const GroupCoverImage = ({
  uri,
  groupId,
  groupName,
  className,
  iconSize = 44,
}: GroupCoverImageProps) => {
  const normalizedUri = uri?.trim() || undefined;
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [normalizedUri]);

  const palette = useMemo(
    () => getPaletteForSeed(groupId || groupName),
    [groupId, groupName]
  );

  if (normalizedUri && !hasError) {
    return (
      <Image
        src={normalizedUri}
        alt={`${groupName || 'Group'} cover`}
        fill
        loading="lazy"
        className={cn('object-cover', className)}
        onError={() => setHasError(true)}
      />
    );
  }

  return (
    <div
      className={cn('relative h-full w-full overflow-hidden', className)}
      style={{
        backgroundImage: `linear-gradient(135deg, ${palette[0]}, ${palette[1]})`,
      }}
    >
      <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/15" />
      <div className="pointer-events-none absolute -bottom-8 left-8 h-20 w-20 rounded-full bg-white/10" />
      <div className="flex h-full w-full items-end justify-end p-3">
        <Users
          size={iconSize}
          className="text-white/25"
          strokeWidth={1.75}
        />
      </div>
    </div>
  );
};

interface GroupAvatarImageProps {
  uri?: string | null;
  groupId?: string;
  groupName?: string;
  className?: string;
  textClassName?: string;
  iconSize?: number;
}

/**
 * Renders a group's avatar image with a deterministic gradient + initials fallback
 * when `uri` is missing or fails to load.
 */
export const GroupAvatarImage = ({
  uri,
  groupId,
  groupName,
  className,
  textClassName = 'text-xl',
  iconSize = 24,
}: GroupAvatarImageProps) => {
  const normalizedUri = uri?.trim() || undefined;
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [normalizedUri]);

  const palette = useMemo(
    () => getPaletteForSeed(groupId || groupName),
    [groupId, groupName]
  );
  const initials = useMemo(() => getGroupInitials(groupName), [groupName]);

  if (normalizedUri && !hasError) {
    return (
      <Image
        src={normalizedUri}
        alt={`${groupName || 'Group'} avatar`}
        fill
        loading="lazy"
        className={cn('object-cover', className)}
        onError={() => setHasError(true)}
      />
    );
  }

  return (
    <div
      className={cn(
        'flex h-full w-full items-center justify-center select-none',
        className
      )}
      style={{
        backgroundImage: `linear-gradient(135deg, ${palette[0]}, ${palette[1]})`,
      }}
    >
      {initials ? (
        <span className={cn('font-bold text-white', textClassName)}>
          {initials}
        </span>
      ) : (
        <Users size={iconSize} className="text-white" />
      )}
    </div>
  );
};
