'use client';
import { PostCardPreview } from '@/components/post/post-card-preview';
import { PostSnapshotDTO } from '@repo/shared';
import { useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useApproveGroupPost as useApprovePostInGroup, useRejectGroupPost as useRejectPostInGroup } from '@repo/shared/hooks';
import { CheckCircle, XCircle } from 'lucide-react';

type ModerationPostSlideProps = {
  groupId: string;
  post: PostSnapshotDTO;
};

export const ModerationPostSlide = ({ groupId, post }: ModerationPostSlideProps) => {
  const [confirmType, setConfirmType] = useState<'approve' | 'reject' | null>(
    null
  );

  const rawPost = post as PostSnapshotDTO & { id?: string; _id?: string };
  const resolvedPostId = rawPost.postId ?? rawPost.id ?? rawPost._id ?? '';
  const previewPost = post.postId ? post : { ...post, postId: resolvedPostId };

  const { mutateAsync: approveMutation, isPending: approveMutationPending } =
    useApprovePostInGroup();
  const { mutateAsync: rejectMutation, isPending: rejectMutationPending } =
    useRejectPostInGroup();

  const isProcessing = approveMutationPending || rejectMutationPending;

  const handleApprove = async () => {
    if (!resolvedPostId) return;
    try {
      return await approveMutation({ postId: resolvedPostId, groupId });
    } finally {
      return setConfirmType(null);
    }
  };

  const handleReject = async () => {
    if (!resolvedPostId) return;
    try {
      return await rejectMutation({ postId: resolvedPostId, groupId });
    } finally {
      return setConfirmType(null);
    }
  };

  return (
    <>
      <div className="flex flex-col gap-3 max-w-[640px] w-full">
        {/* Card bài viết, không cần stats & actions */}
        <PostCardPreview data={previewPost} />

        {/* Hai nút duyệt / từ chối nằm chung với card */}
        <div className="flex items-center justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:border-rose-400/40 dark:text-rose-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
            disabled={isProcessing}
            onClick={() => setConfirmType('reject')}
          >
            <XCircle className="w-4 h-4" />
            Từ chối
          </Button>
          <Button
            size="sm"
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
            disabled={isProcessing}
            onClick={() => setConfirmType('approve')}
          >
            <CheckCircle className="w-4 h-4" />
            Duyệt bài
          </Button>
        </div>
      </div>

      {/* Dialog xác nhận */}
      <AlertDialog
        open={!!confirmType}
        onOpenChange={(open) => !open && !isProcessing && setConfirmType(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmType === 'approve'
                ? 'Duyệt bài viết này?'
                : 'Từ chối bài viết này?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmType === 'approve'
                ? 'Bài viết sẽ được hiển thị với tất cả thành viên trong nhóm.'
                : 'Bài viết sẽ không được hiển thị trong nhóm. Thao tác này không thể hoàn tác.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isProcessing}>Huỷ</AlertDialogCancel>
            <AlertDialogAction
              disabled={isProcessing}
              className={
                confirmType === 'approve'
                  ? 'bg-sky-500 hover:bg-sky-600 text-white'
                  : 'bg-rose-600 hover:bg-rose-700 text-white'
              }
              onClick={confirmType === 'approve' ? handleApprove : handleReject}
            >
              {isProcessing
                ? 'Đang xử lý...'
                : confirmType === 'approve'
                ? 'Duyệt bài'
                : 'Từ chối bài'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
