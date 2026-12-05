'use client';

import React from 'react';

interface NotificationMessageProps {
  message: string;
  metadata?: Record<string, unknown>;
  className?: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Highlights key entities (actorName, postTitle/groupName, or quoted titles)
 * inside a notification message for faster scanning.
 */
export const NotificationMessage = ({
  message,
  metadata = {},
  className,
}: NotificationMessageProps) => {
  const candidates: string[] = [];

  for (const key of ['actorName', 'postTitle', 'targetTitle', 'groupName']) {
    const val = metadata[key];
    if (typeof val === 'string' && val.trim().length > 1) {
      candidates.push(val.trim());
    }
  }

  // Deduplicate and sort longest-first so longer names match before substrings
  const uniqueTerms = Array.from(new Set(candidates)).sort(
    (a, b) => b.length - a.length,
  );

  // Build regex combining explicit entity names and quoted titles ("...")
  const patternParts = [
    ...uniqueTerms.map(escapeRegExp),
    '"[^"\\n]{2,80}"',
  ];

  const regex = new RegExp(`(${patternParts.join('|')})`, 'g');
  const parts = message.split(regex);

  return (
    <p className={className}>
      {parts.map((part, idx) => {
        if (!part) return null;
        const isQuoted = part.startsWith('"') && part.endsWith('"') && part.length >= 4;
        const isEntity = uniqueTerms.includes(part);

        if (isEntity || isQuoted) {
          return (
            <span key={idx} className="font-medium text-slate-800">
              {part}
            </span>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </p>
  );
};
