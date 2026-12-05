'use client';

import { useState } from 'react';
import {
  getPolicyDocument,
  getPolicyReadingLayout,
  policyErrorMessage,
  type Policy,
} from '@repo/shared';
import { Button } from '@/components/ui/button';

export function PolicyDocuments({
  policies,
  heading: Heading = 'h2',
  ai = false,
}: {
  policies: Policy[];
  heading?: 'h1' | 'h2';
  ai?: boolean;
}) {
  return policies.map(({ type, version }) => {
    const document = getPolicyDocument(type, version);
    const layout = document && getPolicyReadingLayout(document);
    const SectionHeading = Heading === 'h1' ? 'h2' : 'h3';
    return (
      <article
        key={type}
        className={
          ai
            ? 'space-y-4'
            : 'space-y-6 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8'
        }
      >
        <Heading
          className={
            ai
              ? 'text-sm font-medium text-slate-600 dark:text-slate-300'
              : 'text-xl font-semibold tracking-tight text-slate-950 sm:text-2xl dark:text-slate-100'
          }
        >
          {document?.title ?? 'Tài liệu chính sách'}{' '}
          <span className="whitespace-nowrap text-sm font-medium text-slate-600 dark:text-slate-300">
            · {version}
          </span>
        </Heading>
        {layout ? (
          <>
            {layout.metadata.length > 0 && (
              <dl className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
                {layout.metadata.map(({ label, value }) => (
                  <div
                    key={label}
                    className="rounded-xl bg-muted/60 px-3.5 py-3"
                  >
                    <dt className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm leading-normal text-slate-600 dark:text-slate-300">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <div
              className={ai ? 'space-y-3' : 'mx-auto max-w-[68ch] space-y-5'}
            >
              {layout.sections.map(({ heading, text, intro, urgent }) => (
                <section
                  key={text}
                  className={
                    urgent
                      ? 'rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3.5 dark:border-amber-400/25 dark:bg-amber-400/5'
                      : ai && heading
                        ? 'rounded-xl border border-border bg-muted/50 px-4 py-3.5'
                        : undefined
                  }
                >
                  {heading && (
                    <SectionHeading className="mb-1.5 font-semibold text-slate-950 dark:text-slate-100">
                      {heading}
                    </SectionHeading>
                  )}
                  <p
                    className={`text-[0.9375rem] leading-[1.75] text-slate-700 dark:text-slate-200 ${intro ? 'font-semibold' : ''}`}
                  >
                    {text}
                  </p>
                </section>
              ))}
            </div>
          </>
        ) : (
          <p role="alert" className="text-sm text-rose-800 dark:text-rose-300">
            Không tải được tài liệu phiên bản {version}.
          </p>
        )}
      </article>
    );
  });
}

export function PolicyPanel({
  policies,
  ai = false,
  loading,
  submitting,
  error,
  onRetry,
  onAccept,
  onBack,
  onHistory,
  onSignOut,
}: {
  policies: Policy[];
  ai?: boolean;
  loading?: boolean;
  submitting?: boolean;
  error?: unknown;
  onRetry: () => void;
  onAccept?: () => void;
  onBack: () => void;
  onHistory?: () => void;
  onSignOut?: () => void;
}) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const hasContent =
    policies.length > 0 &&
    policies.every(({ type, version }) => getPolicyDocument(type, version));
  const hasSelection = policies.every(
    ({ type, version }) => selected[`${type}:${version}`],
  );

  return (
    <div className={ai ? 'flex min-h-0 flex-1 flex-col' : 'space-y-6'}>
      <div
        className={
          ai
            ? 'min-h-24 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-5 [scrollbar-width:thin] sm:px-7'
            : 'space-y-6'
        }
        tabIndex={ai ? 0 : undefined}
      >
        <PolicyDocuments policies={policies} ai={ai} />
        {loading && <p role="status">Đang kiểm tra trạng thái xác nhận…</p>}
      </div>
      <div
        className={
          ai
            ? 'shrink-0 space-y-3 border-t border-border bg-muted/40 px-4 py-4 sm:px-7'
            : 'space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-6'
        }
      >
        {onAccept &&
          !ai &&
          hasContent &&
          policies.map(({ type, version }) => {
            const key = `${type}:${version}`;
            return (
              <label
                key={key}
                className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm leading-6 text-foreground has-checked:border-primary/50 has-checked:bg-primary/10 has-disabled:cursor-default"
              >
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  checked={selected[key] ?? false}
                  disabled={loading || submitting}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSelected((previous) => ({
                      ...previous,
                      [key]: checked,
                    }));
                  }}
                />
                Tôi đồng ý với {getPolicyDocument(type, version)?.title}.
              </label>
            );
          })}
        {!!error && (
          <p role="alert" className="text-sm text-rose-800 dark:text-rose-300">
            {policyErrorMessage(error)}
          </p>
        )}
        <div className="flex flex-wrap gap-2.5 [&>button]:min-h-11 [&>button]:whitespace-normal">
          {onAccept && (
            <Button
              disabled={
                loading || submitting || !hasContent || (!ai && !hasSelection)
              }
              onClick={onAccept}
              className="w-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-slate-200 disabled:text-slate-600 disabled:opacity-100 sm:w-auto dark:disabled:bg-slate-700 dark:disabled:text-slate-200"
            >
              {submitting
                ? 'Đang xác nhận…'
                : ai
                  ? 'Tôi đã đọc và đồng ý tiếp tục'
                  : 'Đồng ý và tiếp tục'}
            </Button>
          )}
          {!!error && (
            <Button
              variant="outline"
              disabled={loading || submitting}
              onClick={onRetry}
            >
              Thử lại
            </Button>
          )}
          <Button variant="outline" onClick={onBack}>
            {ai ? 'Quay lại' : 'Đăng xuất'}
          </Button>
          {onHistory && (
            <Button variant="ghost" onClick={onHistory}>
              Xem và xóa lịch sử
            </Button>
          )}
          {onSignOut && (
            <Button variant="outline" onClick={onSignOut}>
              Đăng xuất
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
