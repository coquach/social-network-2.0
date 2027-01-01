import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useState } from 'react';
import { Image, Text, View } from 'react-native';

import { cn } from '~/lib/cn';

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
    [groupId, groupName],
  );

  if (normalizedUri && !hasError) {
    return (
      <Image
        source={{ uri: normalizedUri }}
        className={cn('h-full w-full', className)}
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
        onError={() => setHasError(true)}
      />
    );
  }

  return (
    <View className={cn('h-full w-full overflow-hidden', className)}>
      <LinearGradient
        colors={palette}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: '100%', height: '100%' }}
      >
        <View className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/15" />
        <View className="absolute -bottom-8 left-8 h-20 w-20 rounded-full bg-white/10" />
        <View className="flex-1 items-end justify-end p-3">
          <Ionicons
            name="people"
            size={iconSize}
            color="rgba(255, 255, 255, 0.25)"
          />
        </View>
      </LinearGradient>
    </View>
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
    [groupId, groupName],
  );
  const initials = useMemo(() => getGroupInitials(groupName), [groupName]);

  if (normalizedUri && !hasError) {
    return (
      <Image
        source={{ uri: normalizedUri }}
        className={cn('h-full w-full', className)}
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
        onError={() => setHasError(true)}
      />
    );
  }

  return (
    <View className={cn('h-full w-full overflow-hidden', className)}>
      <LinearGradient
        colors={palette}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: '100%',
          height: '100%',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {initials ? (
          <Text className={cn('font-bold text-white', textClassName)}>
            {initials}
          </Text>
        ) : (
          <Ionicons name="people" size={iconSize} color="#ffffff" />
        )}
      </LinearGradient>
    </View>
  );
};
