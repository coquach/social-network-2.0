'use client';

import { usePolicyStatus, type PolicyType } from '@repo/shared';
import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { PolicyDocuments } from './policy-panel';

export function SettingsPolicyDocument({ type }: { type: PolicyType }) {
  const session = usePolicyStatus();
  const policy = session?.policies?.find((item) => item.type === type);
  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6">
      <Link
        href="/settings"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline md:hidden"
      >
        <ChevronLeft aria-hidden className="size-4" />
        Cài đặt
      </Link>
      {policy ? (
        <PolicyDocuments policies={[policy]} heading="h1" />
      ) : (
        <p role="alert">Không tải được tài liệu chính sách.</p>
      )}
    </div>
  );
}
