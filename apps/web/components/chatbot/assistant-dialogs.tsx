'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Sparkles } from 'lucide-react';
import React from 'react';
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

export interface AssistantDialogsProps {
  showDeleteCurrent: boolean;
  onShowDeleteCurrentChange: (open: boolean) => void;
  onConfirmDeleteCurrent: () => void;
  isDeleting: boolean;
  isClearing: boolean;
  showClearAll: boolean;
  onShowClearAllChange: (open: boolean) => void;
  onConfirmClearAll: () => void;
}

export function AssistantDialogs({
  showDeleteCurrent,
  onShowDeleteCurrentChange,
  onConfirmDeleteCurrent,
  isDeleting,
  isClearing,
  showClearAll,
  onShowClearAllChange,
  onConfirmClearAll,
}: AssistantDialogsProps) {
  return (
    <>
      <AlertDialog
        open={showDeleteCurrent}
        onOpenChange={onShowDeleteCurrentChange}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa cuộc trò chuyện này?</AlertDialogTitle>
            <AlertDialogDescription>
              Đoạn chat này sẽ bị xóa khỏi lịch sử. Hồ sơ thông tin dài hạn mà AI đã ghi nhớ về bạn vẫn được giữ nguyên.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting || isClearing}>
              Hủy
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={onConfirmDeleteCurrent}
              disabled={isDeleting || isClearing}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {isDeleting || isClearing ? (
                <>
                  <Loader2 size={14} className="mr-1.5 animate-spin" />
                  Đang xóa...
                </>
              ) : (
                'Xóa cuộc trò chuyện'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showClearAll} onOpenChange={onShowClearAllChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xóa toàn bộ lịch sử & hồ sơ AI?</AlertDialogTitle>
            <AlertDialogDescription>
              Toàn bộ các cuộc trò chuyện và hồ sơ ghi nhớ cá nhân dài hạn (User Memory Profile) sẽ bị xóa sạch hoàn toàn. Hành động này không thể hoàn tác.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isClearing}>Hủy</AlertDialogCancel>
            <AlertDialogAction
              onClick={onConfirmClearAll}
              disabled={isClearing}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {isClearing ? (
                <>
                  <Loader2 size={14} className="mr-1.5 animate-spin" />
                  Đang xóa...
                </>
              ) : (
                'Xóa toàn bộ dữ liệu'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export interface ProactiveSwitchModalProps {
  open: boolean;
  onStay: () => void;
  onSwitch: () => void;
}

export function ProactiveSwitchModal({
  open,
  onStay,
  onSwitch,
}: ProactiveSwitchModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/50 p-5 backdrop-blur-xs"
        >
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            transition={{ type: 'spring', damping: 24, stiffness: 300 }}
            className="w-full max-w-[340px] space-y-3 rounded-2xl border border-border bg-card p-5 text-center shadow-2xl"
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-500">
              <Sparkles size={22} />
            </div>
            <h3 className="text-sm font-semibold text-foreground">
              Mở phiên hỗ trợ tâm lý mới?
            </h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Bạn vừa chọn một gợi ý hỗ trợ cảm xúc mới. Cuộc trò chuyện hiện tại sẽ được lưu an toàn trong lịch sử.
            </p>
            <div className="flex items-center gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 flex-1 rounded-xl text-xs cursor-pointer"
                onClick={onStay}
              >
                Ở lại cuộc trò chuyện này
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-9 flex-1 rounded-xl bg-indigo-600 text-xs text-white hover:bg-indigo-700 cursor-pointer"
                onClick={onSwitch}
              >
                Mở cuộc trò chuyện mới
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
