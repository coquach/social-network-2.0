'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { EyeOff, FileDown, RotateCcw, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import {
  commentService,
  MediaType,
  postService,
  ReportStatus,
  shareService,
  TargetType,
  type MediaDTO,
} from '@repo/shared';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAdminUserProfile, useAdminUserTrustStats } from '@/hooks/admin/use-admin-users';
import { useReportsByTarget } from '@/hooks/admin/use-admin-reports';
import { ContentStatus, type ContentEntryDTO } from '@/models/admin/contentEntryDTO';
import { getFullName } from '@/utils/user.utils';
import { getEmotionLabel } from '../../../(main)/emotions/lib/emotion-mappers';
import { AdminDetailDrawer, CopyId, DetailAvatar, DetailStat } from '../../_components/admin-detail-drawer';
import { DetailReports } from '../../_components/detail-reports';
import { TrustBadge } from '../../users/_components/trust-stats';

const typeLabels = {
  [TargetType.POST]: 'Bài viết',
  [TargetType.SHARE]: 'Chia sẻ',
  [TargetType.COMMENT]: 'Bình luận',
};

const moderationLabels = {
  ALLOW: 'Cho phép',
  ALLOW_WITH_WARNING: 'Cho phép kèm cảnh báo',
  ALLOW_WITH_SUPPORT: 'Cho phép kèm hỗ trợ',
  HARD_BLOCK: 'Bị chặn',
};

function ContentMedia({ media, index }: { media: MediaDTO; index: number }) {
  switch (media.type) {
    case MediaType.IMAGE:
      return (
        <div className="relative aspect-video overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
          <Image src={media.url} alt={`Ảnh đính kèm ${index + 1}`} fill unoptimized
            sizes="(max-width: 640px) 100vw, 540px" className="object-contain" />
        </div>
      );
    case MediaType.VIDEO:
      return (
        <video src={media.url} controls preload="metadata" aria-label={`Video đính kèm ${index + 1}`}
          className="max-h-80 w-full rounded-lg bg-black">
          <track kind="captions" />
        </video>
      );
    case MediaType.AUDIO:
      return (
        <audio src={media.url} controls preload="metadata" aria-label={`Âm thanh đính kèm ${index + 1}`}
          className="w-full" />
      );
    case MediaType.FILE:
      return (
        <Button asChild variant="outline" size="sm">
          <a href={media.url} target="_blank" rel="noreferrer"><FileDown className="size-4" />Mở tệp đính kèm</a>
        </Button>
      );
  }
}

function ContentBody({ content, media, label }: { content: string; media: MediaDTO[]; label: string }) {
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-4">
      <h3 className="text-sm font-semibold">{label}</h3>
      {content?.trim() ? (
        <p className="rounded-lg bg-slate-50 p-3 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
          {content}
        </p>
      ) : media.length === 0 ? <p className="text-sm text-slate-500">Không có nội dung.</p> : null}
      {media.map((item, index) => <ContentMedia key={`${item.publicId || item.url}-${index}`} media={item} index={index} />)}
    </section>
  );
}

export function ContentDetailDrawer({
  entry,
  open,
  onOpenChange,
}: {
  entry: ContentEntryDTO;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [hidden, setHidden] = useState(false);
  const [handledReports, setHandledReports] = useState(false);
  const visible = entry.status === ContentStatus.ACTIVE && !hidden;

  const detail = useQuery({
    queryKey: ['admin-content-detail', entry.type, entry.id],
    enabled: open,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      switch (entry.type) {
        case TargetType.POST: return { post: await postService.getPost(entry.id) };
        case TargetType.COMMENT: return { comment: await commentService.getComment(entry.id) };
        case TargetType.SHARE: return { share: await shareService.getShareById(entry.id) };
      }
    },
  });

  const post = detail.data?.post;
  const comment = detail.data?.comment;
  const share = detail.data?.share;
  const originalPost = share?.post;
  const analyzedPost = post ?? originalPost;
  const snapshot = post?.user ?? share?.user;
  const authorId = post?.userId ?? comment?.userId ?? share?.userId;
  const author = useAdminUserProfile(open ? authorId : undefined);
  const trust = useAdminUserTrustStats(open ? authorId : undefined);
  const authorName = author.data ? getFullName(author.data) : snapshot ? getFullName(snapshot) : '';
  const media = entry.medias?.length ? entry.medias : post?.media ?? (comment?.media ? [comment.media] : []);
  const analysis = analyzedPost?.moderationAction;
  const hasAnalysis = Boolean(
    analyzedPost?.mainEmotion || analyzedPost?.secondaryEmotions?.length ||
    analysis || analyzedPost?.warningReason || analyzedPost?.needsMentalSupport
  );

  const reportQuery = useReportsByTarget(open ? entry.id : undefined, entry.type);
  const reports = reportQuery.data?.pages.flatMap((page) => page.data) ?? [];
  const pendingReports = reports.some((report) => report.status === ReportStatus.PENDING)
    || (!handledReports && entry.reportPendingCount > 0 && (!reportQuery.data || reportQuery.hasNextPage));
  const { resolveTargetMutation, ignoreReportMutation } = reportQuery;
  const busy = resolveTargetMutation.isPending || ignoreReportMutation.isPending;

  return (
    <AdminDetailDrawer
      open={open}
      onOpenChange={onOpenChange}
      title="Chi tiết nội dung"
      header={
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge className="bg-sky-50 text-sky-700">{typeLabels[entry.type]}</Badge>
            <Badge className={visible ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}>
              {visible ? 'Đang hiển thị' : analysis === 'HARD_BLOCK' && !originalPost ? 'Bị chặn' : 'Đã ẩn'}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <CopyId id={entry.id} />
            <time dateTime={new Date(entry.createdAt).toISOString()}>
              {new Date(entry.createdAt).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
          </div>
        </div>
      }
      footer={
        <>
          {pendingReports ? (
            <Button variant="outline" disabled={busy} onClick={() => {
              ignoreReportMutation.mutate(undefined, { onSuccess: () => setHandledReports(true) });
            }}>
              <X className="size-4" />
              {ignoreReportMutation.isPending ? 'Đang bỏ qua…' : 'Bỏ qua báo cáo'}
            </Button>
          ) : null}
          {visible ? (
            <Button variant="destructive" disabled={busy} onClick={() => {
              resolveTargetMutation.mutate(undefined, { onSuccess: () => {
                setHidden(true);
                setHandledReports(true);
              } });
            }}>
              <EyeOff className="size-4" />
              {resolveTargetMutation.isPending ? 'Đang ẩn…' : 'Ẩn nội dung'}
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link href={{ pathname: '/admin/moderations', query: { targetId: entry.id, targetType: entry.type } }}>
                <RotateCcw className="size-4" /> Tìm hồ sơ để khôi phục
              </Link>
            </Button>
          )}
        </>
      }
    >
      <section className="space-y-2 rounded-xl border border-slate-200 p-4">
        <h3 className="text-sm font-semibold">Tác giả</h3>
        {authorId ? (
          <div className="flex items-start gap-3">
            <DetailAvatar name={authorName} src={author.data?.avatarUrl ?? snapshot?.avatarUrl} />
            <div className="min-w-0 space-y-2">
              <div>
                <p className="text-sm font-medium [overflow-wrap:anywhere]">{authorName || 'Người dùng'}</p>
                {author.data?.email ? <p className="text-xs [overflow-wrap:anywhere] text-slate-500">{author.data.email}</p> : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CopyId id={authorId} label="ID tác giả" />
                {trust.data ? <TrustBadge stats={trust.data} /> : null}
              </div>
            </div>
          </div>
        ) : detail.isLoading ? (
          <p role="status" className="text-sm text-slate-500">Đang tải tác giả…</p>
        ) : (
          <p className="text-sm text-slate-500">Thông tin tác giả không khả dụng.</p>
        )}
      </section>

      <ContentBody content={entry.content} media={media} label="Nội dung đầy đủ" />
      {originalPost ? (
        <ContentBody content={originalPost.content} media={originalPost.media ?? []} label="Bài viết được chia sẻ" />
      ) : null}

      {post?.postStat ? (
        <dl className="grid grid-cols-3 gap-2">
          <DetailStat label="Lượt tương tác">{post.postStat.reactions}</DetailStat>
          <DetailStat label="Bình luận">{post.postStat.comments}</DetailStat>
          <DetailStat label="Chia sẻ">{post.postStat.shares}</DetailStat>
        </dl>
      ) : null}

      {hasAnalysis && analyzedPost ? (
        <section className="space-y-3 rounded-xl border border-slate-200 p-4">
          <h3 className="text-sm font-semibold">
            {originalPost ? 'Phân tích AI & kiểm duyệt bài viết gốc' : 'Phân tích AI & kiểm duyệt'}
          </h3>
          <div className="flex flex-wrap gap-2">
            {analyzedPost.mainEmotion ? (
              <Badge className="bg-sky-50 text-sky-700">
                {getEmotionLabel(analyzedPost.mainEmotion) ?? analyzedPost.mainEmotion}
              </Badge>
            ) : null}
            {analyzedPost.secondaryEmotions?.filter((emotion) => emotion !== analyzedPost.mainEmotion).map((emotion) => (
              <Badge variant="outline" key={emotion}>{getEmotionLabel(emotion) ?? emotion}</Badge>
            ))}
            {analysis ? <Badge className="bg-slate-100 text-slate-700">{moderationLabels[analysis]}</Badge> : null}
          </div>
          {analyzedPost.warningReason ? <p className="text-sm text-amber-800">{analyzedPost.warningReason}</p> : null}
          {analyzedPost.needsMentalSupport ? <p className="text-sm text-slate-600">AI đề xuất hỗ trợ tinh thần.</p> : null}
        </section>
      ) : null}

      <DetailReports
        reports={reports}
        loading={reportQuery.isLoading}
        failed={reportQuery.isError}
        hasMore={reportQuery.hasNextPage}
        loadingMore={reportQuery.isFetchingNextPage}
        onLoadMore={() => { void reportQuery.fetchNextPage(); }}
        onRetry={() => { void reportQuery.refetch(); }}
      />
    </AdminDetailDrawer>
  );
}
