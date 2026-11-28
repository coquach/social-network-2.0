'use client';

import { sanitizeActionUrl } from '@repo/shared';
import { Check, Copy } from 'lucide-react';
import React, { useState } from 'react';
import { toast } from 'sonner';

interface CodeBlockProps {
  language: string;
  code: string;
}

function CodeBlock({ language, code }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    void navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    toast.success('Đã sao chép đoạn mã');
  };

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-border bg-muted/50">
      <div className="flex items-center justify-between border-b border-border/60 bg-muted/80 px-3 py-1.5 text-[11px] text-muted-foreground">
        <span className="font-mono uppercase tracking-wide">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopyCode}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition hover:bg-background hover:text-foreground cursor-pointer"
        >
          {copied ? (
            <>
              <Check size={12} className="text-emerald-500" />
              <span>Đã chép</span>
            </>
          ) : (
            <>
              <Copy size={12} />
              <span>Sao chép</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed font-mono text-foreground select-text">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInlineStyles(text: string): React.ReactNode[] {
  const tokenRegex =
    /(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, i) => {
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      const safeHref = sanitizeActionUrl(linkMatch[2], 'web');
      if (safeHref) {
        const isExternal = /^https?:\/\//i.test(safeHref);
        return (
          <a
            key={i}
            href={safeHref}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
          >
            {label}
          </a>
        );
      }
      return label;
    }

    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={i} className="italic text-foreground/90">
          {part.slice(1, -1)}
        </em>
      );
    }

    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-primary"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return part;
  });
}

function renderTextSegment(segment: string, baseKey: string) {
  const paragraphs = segment.split(/\n{2,}/);

  return paragraphs.map((paragraph, pIdx) => {
    const lines = paragraph.split('\n');
    return (
      <div key={`${baseKey}-p-${pIdx}`} className="space-y-1">
        {lines.map((line, lIdx) => {
          const trimmed = line.trim();
          if (!trimmed) {
            return null;
          }

          if (trimmed.startsWith('### ')) {
            return (
              <h4
                key={lIdx}
                className="pt-1.5 text-sm font-semibold text-foreground"
              >
                {renderInlineStyles(trimmed.slice(4))}
              </h4>
            );
          }

          if (trimmed.startsWith('## ')) {
            return (
              <h3
                key={lIdx}
                className="pt-2 text-[15px] font-semibold text-foreground"
              >
                {renderInlineStyles(trimmed.slice(3))}
              </h3>
            );
          }

          if (trimmed.startsWith('# ')) {
            return (
              <h2
                key={lIdx}
                className="pt-2 text-base font-bold text-foreground"
              >
                {renderInlineStyles(trimmed.slice(2))}
              </h2>
            );
          }

          if (trimmed.startsWith('> ')) {
            return (
              <blockquote
                key={lIdx}
                className="border-l-2 border-primary/50 pl-3 italic text-muted-foreground"
              >
                {renderInlineStyles(trimmed.slice(2))}
              </blockquote>
            );
          }

          if (
            trimmed.startsWith('- ') ||
            trimmed.startsWith('* ') ||
            trimmed.startsWith('• ')
          ) {
            return (
              <div key={lIdx} className="flex items-start gap-2 pl-2">
                <span className="font-bold text-primary">•</span>
                <span className="flex-1">
                  {renderInlineStyles(trimmed.slice(2))}
                </span>
              </div>
            );
          }

          const matchNumber = trimmed.match(/^(\d+)\.\s+(.*)/);
          if (matchNumber) {
            return (
              <div key={lIdx} className="flex items-start gap-2 pl-2">
                <span className="font-semibold text-primary">
                  {matchNumber[1]}.
                </span>
                <span className="flex-1">
                  {renderInlineStyles(matchNumber[2])}
                </span>
              </div>
            );
          }

          return (
            <p key={lIdx} className="min-h-[1.25rem]">
              {renderInlineStyles(line)}
            </p>
          );
        })}
      </div>
    );
  });
}

export interface AssistantMarkdownProps {
  content: string;
}

export function AssistantMarkdown({ content }: AssistantMarkdownProps) {
  const blocks: Array<
    | { type: 'text'; value: string }
    | { type: 'code'; language: string; value: string }
  > = [];

  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = fenceRegex.exec(content);

  while (match !== null) {
    if (match.index > lastIndex) {
      blocks.push({
        type: 'text',
        value: content.slice(lastIndex, match.index),
      });
    }
    blocks.push({
      type: 'code',
      language: match[1] || '',
      value: match[2].replace(/\n$/, ''),
    });
    lastIndex = match.index + match[0].length;
    match = fenceRegex.exec(content);
  }

  if (lastIndex < content.length) {
    blocks.push({
      type: 'text',
      value: content.slice(lastIndex),
    });
  }

  return (
    <div className="space-y-2 text-sm leading-relaxed text-foreground select-text">
      {blocks.map((block, idx) =>
        block.type === 'code' ? (
          <CodeBlock
            key={`code-${idx}`}
            language={block.language}
            code={block.value}
          />
        ) : (
          <React.Fragment key={`text-${idx}`}>
            {renderTextSegment(block.value, `seg-${idx}`)}
          </React.Fragment>
        ),
      )}
    </div>
  );
}
