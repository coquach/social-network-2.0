import { Ionicons } from '@expo/vector-icons';
import type {
  NotificationDisplayVariant,
  NotificationIconKey,
  ResolvedNotificationDisplay,
} from '@repo/shared';
import React, { useState } from 'react';
import { Image, View } from 'react-native';

const IONICON_MAP: Record<
  NotificationIconKey,
  { name: keyof typeof Ionicons.glyphMap; color: string }
> = {
  ShieldAlert: { name: 'shield-outline', color: '#e11d48' },
  AlertTriangle: { name: 'warning-outline', color: '#d97706' },
  HeartHandshake: { name: 'heart-circle-outline', color: '#0d9488' },
  Heart: { name: 'heart', color: '#0284c7' },
  MessageCircle: { name: 'chatbubble-ellipses', color: '#0284c7' },
  UserPlus: { name: 'person-add', color: '#0284c7' },
  Users: { name: 'people', color: '#0284c7' },
  Bell: { name: 'notifications', color: '#0284c7' },
};

const VARIANT_BG_MAP: Record<NotificationDisplayVariant, string> = {
  critical: 'bg-rose-50 dark:bg-rose-500/15',
  warning: 'bg-amber-50 dark:bg-amber-500/15',
  wellness: 'bg-teal-50 dark:bg-teal-500/15',
  interaction: 'bg-sky-50 dark:bg-sky-500/15',
  system: 'bg-sky-50 dark:bg-sky-500/15',
};

const BADGE_BG_COLOR: Record<string, string> = {
  'bg-rose-500': '#f43f5e',
  'bg-sky-500': '#0ea5e9',
  'bg-indigo-500': '#6366f1',
  'bg-teal-500': '#14b8a6',
};

interface NotificationAvatarProps {
  display: ResolvedNotificationDisplay;
}

export function NotificationAvatar({ display }: NotificationAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const mainIcon = IONICON_MAP[display.iconKey] ?? IONICON_MAP.Bell;
  const badgeIcon = display.badgeIconKey
    ? IONICON_MAP[display.badgeIconKey]
    : null;

  if (display.actorAvatar && !imgError) {
    return (
      <View className="relative w-11 h-11 mr-3 mt-0.5">
        <Image
          source={{ uri: display.actorAvatar }}
          onError={() => setImgError(true)}
          className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-800"
        />
        {badgeIcon && (
          <View
            style={{
              backgroundColor:
                BADGE_BG_COLOR[display.badgeBgClass] ?? '#0ea5e9',
            }}
            className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full items-center justify-center border-2 border-white dark:border-app-bg-dark"
          >
            <Ionicons name={badgeIcon.name} size={10} color="#ffffff" />
          </View>
        )}
      </View>
    );
  }

  return (
    <View
      className={`w-11 h-11 rounded-xl items-center justify-center mr-3 mt-0.5 ${VARIANT_BG_MAP[display.variant]}`}
    >
      <Ionicons name={mainIcon.name} size={21} color={mainIcon.color} />
    </View>
  );
}
