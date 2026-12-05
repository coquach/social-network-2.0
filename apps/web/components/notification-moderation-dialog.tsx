'use client';

import React from 'react';
import { ShieldAlert, Clock, FileText } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { NotificationDTO } from '@repo/shared';
import { resolveNotificationDisplay } from '@/lib/notification-display';

interface NotificationModerationDialogProps {
  notif: NotificationDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function pickString(
  meta: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const val = meta[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

export const NotificationModerationDialog = ({
  notif,
  open,
  onOpenChange,
}: NotificationModerationDialogProps) => {
  if (!notif) return null;

  const display = resolveNotificationDisplay(notif);
  const meta = display.metadata;

  const reason =
    pickString(meta, ['reason', 'moderationReason', 'violationReason', 'detail']) ??
    display.displayMessage;
  const targetType = pickString(meta, ['targetType', 'contentType']);
  const actionTaken = pickString(meta, ['action', 'decision', 'status']);
  const contentPreview = pickString(meta, ['contentPreview', 'content', 'snippet']);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md bg-white border-slate-100 rounded-2xl">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert size={20} />
            </div>
            <div className="min-w-0">
              <DialogTitle className="text-base font-semibold text-slate-900 text-left">
                {display.displayTitle}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                <Clock size={12} />
                <span>{display.relativeTime}</span>
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 py-1">
          {reason && (
            <div className="rounded-xl bg-rose-50/60 border border-rose-100 p-3.5">
              <p className="text-xs font-semibold text-rose-700 mb-1">
                Lý do kiểm duyệt
              </p>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {reason}
              </p>
            </div>
          )}

          {(targetType || actionTaken) && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              {targetType && (
                <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2">
                  <span className="text-slate-400 block">Loại nội dung</span>
                  <span className="font-medium text-slate-700">{targetType}</span>
                </div>
              )}
              {actionTaken && (
                <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2">
                  <span className="text-slate-400 block">Trạng thái xử lý</span>
                  <span className="font-medium text-slate-700">{actionTaken}</span>
                </div>
              )}
            </div>
          )}

          {contentPreview && contentPreview !== reason && (
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
              <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5 mb-1">
                <FileText size={13} />
                Nội dung liên quan
              </p>
              <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed">
                {contentPreview}
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            onClick={() => onOpenChange(false)}
            className="w-full sm:w-auto bg-sky-500 hover:bg-sky-600 text-white rounded-xl"
          >
            Đã hiểu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
