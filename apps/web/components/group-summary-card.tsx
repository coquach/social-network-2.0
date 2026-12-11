'use client';

import { GroupAvatarImage, GroupCoverImage } from '@/components/group-media';
import { Skeleton } from '@/components/ui/skeleton';
import { GroupDTO, getGroupCategoryLabel } from '@repo/shared';
import clsx from 'clsx';
import { Globe, HeartHandshake, Lock, Sparkles, Tag, Users, Calendar } from 'lucide-react';
import Link from 'next/link';

interface GroupCardProps {
  group: GroupDTO;
  className?: string;
}

export const GroupCardSummary = ({
  group,
  className,
}: GroupCardProps) => {
  const PrivacyIcon =
    group.privacy === 'PUBLIC'
      ? Globe
      : group.privacy === 'PRIVATE'
      ? Users
      : Lock;

   

  const categoryLabel = getGroupCategoryLabel(group.category);
  const tags = group.tags?.filter(Boolean).slice(0, 3) ?? [];
  const reasons = group.recommendationReasons?.filter(Boolean) ?? [];
  const friendMemberCount = group.friendMemberCount ?? 0;

  return (
    <Link
      href={`/groups/${group.id}`}
      className={clsx(
        'flex flex-col w-full h-full rounded-2xl overflow-hidden border not-dark:bg-white hover:shadow-md transition-all duration-200 dark:bg-card',
        className
      )}
    >
      {/* COVER + AVATAR */}
      <div className="relative w-full h-36 not-dark:bg-slate-100 dark:bg-muted">
        <GroupCoverImage
          uri={group.coverImageUrl}
          groupId={group.id}
          groupName={group.name}
          iconSize={48}
        />
        <div className="absolute -bottom-5 left-4 h-16 w-16 overflow-hidden rounded-full border-2 border-white not-dark:bg-white shadow-sm dark:bg-card dark:border-card">
          <GroupAvatarImage
            uri={group.avatarUrl}
            groupId={group.id}
            groupName={group.name}
            textClassName="text-xl"
            iconSize={26}
          />
        </div>
      </div>

      {/* INFO BELOW */}
      <div className="flex flex-1 flex-col p-4 pt-7">
        {reasons.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {reasons.slice(0, 2).map((reason) => {
              const isSupportive =
                reason === 'Không gian chia sẻ & hỗ trợ tinh thần';
              return (
                <span
                  key={reason}
                  className={clsx(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                    isSupportive
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-400/30 dark:text-emerald-300'
                      : 'border-violet-200 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:border-violet-400/30 dark:text-violet-300'
                  )}
                >
                  {isSupportive ? (
                    <HeartHandshake size={12} className="shrink-0" />
                  ) : (
                    <Sparkles size={12} className="shrink-0" />
                  )}
                  <span className="line-clamp-1">{reason}</span>
                </span>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-2 mb-1">
          <h3 className="font-semibold not-dark:text-gray-900 text-sm line-clamp-1 dark:text-foreground">
            {group.name}
          </h3>
          <PrivacyIcon size={15} className="not-dark:text-gray-500 shrink-0 dark:text-muted-foreground" />
        </div>

        {categoryLabel && (
          <div className="mb-2 flex items-center gap-1 text-[11px] font-medium text-sky-700 dark:text-sky-400">
            <Tag size={11} className="shrink-0" />
            <span className="truncate">{categoryLabel}</span>
          </div>
        )}

        <p className="text-xs not-dark:text-gray-600 line-clamp-2 leading-relaxed mb-3 dark:text-muted-foreground">
          {group.description && group.description.trim().length > 0
            ? group.description
            : 'Chưa có mô tả nào.'}
        </p>

        {tags.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md not-dark:bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium not-dark:text-slate-600 dark:bg-muted dark:text-muted-foreground"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {friendMemberCount > 0 && (
          <p className="mb-2 text-[11px] font-medium not-dark:text-slate-600 dark:text-muted-foreground">
            {friendMemberCount} bạn bè đang tham gia
          </p>
        )}

        {/* FOOTER INFO */}
        <div className="mt-auto flex items-center justify-between gap-4 text-xs not-dark:text-gray-500 dark:text-muted-foreground">
          <span className="flex items-center gap-1">
            <Users size={13} className="not-dark:text-gray-400 dark:text-muted-foreground" />
            {group.members}
          </span>

          <span className="flex items-center gap-1">
            <Calendar size={13} className="not-dark:text-gray-400 dark:text-muted-foreground" />
            {new Date(group.createdAt).toLocaleDateString('vi-VN', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            })}
          </span>
        </div>
      </div>
    </Link>
  );
};

GroupCardSummary.Skeleton = function GroupCardSummarySkeleton() {
  return (
    <div className="w-full rounded-xl overflow-hidden not-dark:bg-white border dark:bg-card">
      {/* IMAGE SKELETON */}
      <div className="relative">
        <Skeleton className="w-full h-36" />
        <Skeleton className="absolute -bottom-5 left-4 h-12 w-12 rounded-full" />
      </div>

      <div className="p-4 pt-7">
        <Skeleton className="h-4 w-40 mb-3" />

        <Skeleton className="h-3 w-full mb-2" />
        <Skeleton className="h-3 w-5/6 mb-3" />

        <div className="flex gap-4">
          <Skeleton className="h-3 w-10" />
          <Skeleton className="h-3 w-14" />
        </div>
      </div>
    </div>
  );
};

