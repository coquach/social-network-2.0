'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  Bell,
  Heart,
  HeartHandshake,
  MessageCircle,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { BLUR_PLACEHOLDERS } from '@/lib/blur-placeholder';
import type {
  NotificationDisplayVariant,
  NotificationIconKey,
  ResolvedNotificationDisplay,
} from '@/lib/notification-display';

const ICON_MAP: Record<
  NotificationIconKey,
  React.ComponentType<{ className?: string; size?: number }>
> = {
  ShieldAlert,
  AlertTriangle,
  HeartHandshake,
  Heart,
  MessageCircle,
  UserPlus,
  Users,
  Bell,
};

/**
 * Defined directly inside apps/web so Tailwind v4 always scans and generates these utility classes.
 */
const VARIANT_CONTAINER_CLASSES: Record<NotificationDisplayVariant, string> = {
  critical: 'bg-rose-50 text-rose-600',
  warning: 'bg-amber-50 text-amber-600',
  wellness: 'bg-teal-50 text-teal-600',
  interaction: 'bg-sky-50 text-sky-600',
  system: 'bg-sky-50 text-sky-600',
};

const BADGE_BG_CLASSES: Record<string, string> = {
  'bg-rose-500': 'bg-rose-500',
  'bg-sky-500': 'bg-sky-500',
  'bg-indigo-500': 'bg-indigo-500',
  'bg-teal-500': 'bg-teal-500',
};

interface NotificationAvatarProps {
  display: ResolvedNotificationDisplay;
  alt?: string;
}

/**
 * Renders either the actor's circular avatar (with a small semantic corner badge)
 * or a crisp semantic icon container (`w-10 h-10 rounded-xl`).
 */
export const NotificationAvatar = ({
  display,
  alt = 'Thông báo',
}: NotificationAvatarProps) => {
  const [imgError, setImgError] = useState(false);

  const MainIcon = ICON_MAP[display.iconKey] ?? Bell;
  const BadgeIcon = display.badgeIconKey
    ? ICON_MAP[display.badgeIconKey]
    : null;

  if (display.actorAvatar && !imgError) {
    return (
      <div className="relative w-10 h-10 shrink-0">
        <Image
          src={display.actorAvatar}
          alt={alt}
          width={40}
          height={40}
          loading="lazy"
          placeholder="blur"
          blurDataURL={BLUR_PLACEHOLDERS.avatar}
          onError={() => setImgError(true)}
          className="w-10 h-10 rounded-full border border-slate-100 object-cover"
        />
        {BadgeIcon && (
          <span
            className={cn(
              'absolute -bottom-0.5 -right-0.5 w-4.5 h-4.5 rounded-full flex items-center justify-center text-white ring-2 ring-white',
              BADGE_BG_CLASSES[display.badgeBgClass] ?? 'bg-sky-500',
            )}
          >
            <BadgeIcon size={10} />
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
        VARIANT_CONTAINER_CLASSES[display.variant] ?? 'bg-sky-50 text-sky-600',
      )}
    >
      <MainIcon size={20} />
    </div>
  );
};
