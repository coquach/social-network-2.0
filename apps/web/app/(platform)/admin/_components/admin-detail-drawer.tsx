'use client';

import { useRef, type ReactNode } from 'react';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';

export function AdminDetailDrawer({
  open,
  onOpenChange,
  title,
  header,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  header: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const triggerRef = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        aria-describedby={undefined}
        className="w-full max-w-full gap-0 overflow-hidden border-slate-200 bg-white sm:max-w-[580px]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current = document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
          titleRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (!triggerRef.current?.isConnected) return;
          event.preventDefault();
          triggerRef.current.focus();
        }}
      >
        <SheetHeader className="shrink-0 gap-3 border-b border-slate-200 px-5 py-4 text-left">
          <SheetTitle ref={titleRef} tabIndex={-1} className="pr-8 text-sm text-slate-600 outline-none">
            {title}
          </SheetTitle>
          {header}
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 motion-safe:scroll-smooth">
          {children}
        </div>
        {footer ? (
          <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </footer>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

export function DetailAvatar({ name, src, className }: {
  name: string;
  src?: string;
  className?: string;
}) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();

  return (
    <Avatar className={cn('size-10 border border-slate-200', className)}>
      <AvatarImage src={src || undefined} alt="" className="object-cover" />
      <AvatarFallback className="rounded-none bg-sky-50 font-semibold text-sky-700">
        {initials || '?'}
      </AvatarFallback>
    </Avatar>
  );
}

export function CopyId({ id, label = 'ID' }: { id: string; label?: string }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      title={`${label}: ${id}`}
      aria-label={`Sao chép ${label}`}
      className="h-7 max-w-full gap-1.5 px-2 font-mono text-xs text-slate-600"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(id);
          toast.success(`Đã sao chép ${label}`);
        } catch {
          toast.error(`Không thể sao chép ${label}`);
        }
      }}
    >
      <span>{id.length > 16 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id}</span>
      <Copy className="size-3" />
    </Button>
  );
}

export function DetailStat({ label, children, className }: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0 space-y-1.5 rounded-lg border border-slate-200 p-3', className)}>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="text-sm font-medium break-words">{children}</dd>
    </div>
  );
}
