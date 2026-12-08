import { Ionicons } from "@expo/vector-icons";
import { sanitizeActionUrl } from "@repo/shared";
import * as Clipboard from "expo-clipboard";
import React from "react";
import {
  Linking,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const MONO_FONT_FAMILY = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: "monospace",
});

type CodeBlockProps = {
  language: string;
  code: string;
};

function CodeBlock({ language, code }: CodeBlockProps) {
  const [copied, setCopied] = React.useState(false);

  const handleCopyCode = () => {
    void Clipboard.setStringAsync(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <View className="my-1.5 overflow-hidden rounded-xl border border-app-border bg-app-surface dark:border-app-border-dark dark:bg-app-surface-dark">
      <View className="flex-row items-center justify-between border-b border-app-border/70 bg-app-surface-elevated px-3 py-1.5 dark:border-app-border-dark/70 dark:bg-app-surface-elevated-dark">
        <Text
          style={{ fontFamily: MONO_FONT_FAMILY }}
          className="text-[11px] uppercase tracking-wide text-app-muted-fg dark:text-app-muted-fg-dark"
        >
          {language || "code"}
        </Text>
        <TouchableOpacity
          onPress={handleCopyCode}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Sao chép đoạn mã"
          className="flex-row items-center gap-1 rounded-md px-1.5 py-0.5"
        >
          <Ionicons
            name={copied ? "checkmark" : "copy-outline"}
            size={12}
            color={copied ? "#10b981" : "#6b8aa1"}
          />
          <Text className="text-[11px] font-medium text-app-muted-fg dark:text-app-muted-fg-dark">
            {copied ? "Đã chép" : "Sao chép"}
          </Text>
        </TouchableOpacity>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ padding: 10 }}
      >
        <Text
          selectable
          style={{ fontFamily: MONO_FONT_FAMILY }}
          className="text-xs leading-5 text-app-fg dark:text-app-fg-dark"
        >
          {code}
        </Text>
      </ScrollView>
    </View>
  );
}

type InlineRenderOptions = {
  onNavigate?: (path: string) => void;
};

function handleLinkPress(
  safeHref: string,
  onNavigate?: (path: string) => void,
) {
  if (/^https?:\/\//i.test(safeHref)) {
    void Linking.openURL(safeHref);
    return;
  }
  onNavigate?.(safeHref);
}

function renderInlineStyles(
  text: string,
  options?: InlineRenderOptions,
): React.ReactNode[] {
  const tokenRegex =
    /(\[[^\]]+\]\([^)]+\)|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|`[^`\n]+`)/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, index) => {
    if (!part) return null;

    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      const safeHref = sanitizeActionUrl(linkMatch[2], "native");
      if (safeHref) {
        return (
          <Text
            key={index}
            onPress={() => handleLinkPress(safeHref, options?.onNavigate)}
            className="font-medium text-app-primary underline dark:text-app-primary-dark"
          >
            {label}
          </Text>
        );
      }
      return label;
    }

    if (
      (part.startsWith("**") && part.endsWith("**") && part.length > 4) ||
      (part.startsWith("__") && part.endsWith("__") && part.length > 4)
    ) {
      return (
        <Text
          key={index}
          className="font-bold text-app-fg dark:text-app-fg-dark"
        >
          {part.slice(2, -2)}
        </Text>
      );
    }

    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <Text
          key={index}
          className="italic text-app-fg dark:text-app-fg-dark"
        >
          {part.slice(1, -1)}
        </Text>
      );
    }

    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <Text
          key={index}
          style={{ fontFamily: MONO_FONT_FAMILY }}
          className="bg-app-surface-elevated text-xs text-app-primary dark:bg-app-surface-dark dark:text-app-primary-dark"
        >
          {` ${part.slice(1, -1)} `}
        </Text>
      );
    }

    return part;
  });
}

function renderTextSegment(
  segment: string,
  baseKey: string,
  options?: InlineRenderOptions,
): React.ReactNode[] {
  const paragraphs = segment.split(/\r?\n\s*\r?\n/);

  return paragraphs
    .map((paragraph, pIdx) => {
      const lines = paragraph
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0);

      if (lines.length === 0) {
        return null;
      }

      return (
        <View key={`${baseKey}-p-${pIdx}`} className="gap-1">
          {lines.map((line, lIdx) => {
            const trimmed = line.trim();

            if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
              return (
                <View
                  key={lIdx}
                  className="my-1 h-[1px] bg-app-border dark:bg-app-border-dark"
                />
              );
            }

            if (trimmed.startsWith("### ")) {
              return (
                <Text
                  key={lIdx}
                  className="pt-1 text-sm font-bold leading-5 text-app-fg dark:text-app-fg-dark"
                >
                  {renderInlineStyles(trimmed.slice(4), options)}
                </Text>
              );
            }

            if (trimmed.startsWith("## ")) {
              return (
                <Text
                  key={lIdx}
                  className="pt-1.5 text-[15px] font-bold leading-[22px] text-app-fg dark:text-app-fg-dark"
                >
                  {renderInlineStyles(trimmed.slice(3), options)}
                </Text>
              );
            }

            if (trimmed.startsWith("# ")) {
              return (
                <Text
                  key={lIdx}
                  className="pt-1.5 text-base font-bold leading-6 text-app-fg dark:text-app-fg-dark"
                >
                  {renderInlineStyles(trimmed.slice(2), options)}
                </Text>
              );
            }

            if (trimmed.startsWith("> ")) {
              return (
                <View
                  key={lIdx}
                  className="border-l-2 border-app-primary/50 pl-2.5"
                >
                  <Text className="text-sm italic leading-5 text-app-muted-fg dark:text-app-muted-fg-dark">
                    {renderInlineStyles(trimmed.slice(2), options)}
                  </Text>
                </View>
              );
            }

            const bulletMatch = line.match(/^(\s*)([-*•])\s+(.*)$/);
            if (bulletMatch) {
              const indentSpaces = bulletMatch[1]?.length ?? 0;
              const indentLevel = Math.min(Math.floor(indentSpaces / 2), 3);
              return (
                <View
                  key={lIdx}
                  style={{ paddingLeft: 4 + indentLevel * 12 }}
                  className="flex-row items-start gap-2"
                >
                  <Text className="text-sm font-bold leading-5 text-app-primary dark:text-app-primary-dark">
                    •
                  </Text>
                  <Text className="flex-1 text-sm leading-5 text-app-fg dark:text-app-fg-dark">
                    {renderInlineStyles(bulletMatch[3], options)}
                  </Text>
                </View>
              );
            }

            const orderedMatch = line.match(/^(\s*)(\d+)\.\s+(.*)$/);
            if (orderedMatch) {
              const indentSpaces = orderedMatch[1]?.length ?? 0;
              const indentLevel = Math.min(Math.floor(indentSpaces / 2), 3);
              return (
                <View
                  key={lIdx}
                  style={{ paddingLeft: 4 + indentLevel * 12 }}
                  className="flex-row items-start gap-2"
                >
                  <Text className="text-sm font-semibold leading-5 text-app-primary dark:text-app-primary-dark">
                    {orderedMatch[2]}.
                  </Text>
                  <Text className="flex-1 text-sm leading-5 text-app-fg dark:text-app-fg-dark">
                    {renderInlineStyles(orderedMatch[3], options)}
                  </Text>
                </View>
              );
            }

            return (
              <Text
                key={lIdx}
                className="text-sm leading-5 text-app-fg dark:text-app-fg-dark"
              >
                {renderInlineStyles(line, options)}
              </Text>
            );
          })}
        </View>
      );
    })
    .filter(Boolean);
}

export type AssistantMarkdownProps = {
  content: string;
  onNavigate?: (path: string) => void;
};

/**
 * Renders assistant Markdown responses using native React Native primitives
 * synced with the chat bubble typography and theme tokens.
 */
export function AssistantMarkdown({
  content,
  onNavigate,
}: AssistantMarkdownProps) {
  const blocks = React.useMemo(() => {
    const parsed: (
      | { type: "text"; value: string }
      | { type: "code"; language: string; value: string }
    )[] = [];

    const fenceRegex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null = fenceRegex.exec(content);

    while (match !== null) {
      if (match.index > lastIndex) {
        parsed.push({
          type: "text",
          value: content.slice(lastIndex, match.index),
        });
      }
      parsed.push({
        type: "code",
        language: match[1] || "",
        value: match[2].replace(/\r?\n$/, ""),
      });
      lastIndex = match.index + match[0].length;
      match = fenceRegex.exec(content);
    }

    if (lastIndex < content.length) {
      parsed.push({
        type: "text",
        value: content.slice(lastIndex),
      });
    }

    return parsed;
  }, [content]);

  return (
    <View className="gap-2">
      {blocks.map((block, idx) =>
        block.type === "code" ? (
          <CodeBlock
            key={`code-${idx}`}
            language={block.language}
            code={block.value}
          />
        ) : (
          <React.Fragment key={`seg-${idx}`}>
            {renderTextSegment(block.value, `seg-${idx}`, { onNavigate })}
          </React.Fragment>
        ),
      )}
    </View>
  );
}
