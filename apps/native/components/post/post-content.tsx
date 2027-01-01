import React from 'react';
import { Pressable, Text, View } from 'react-native';

export interface PostContentProps {
  text?: string | null;
  isShared?: boolean;
  collapsedLines?: number;
  defaultExpanded?: boolean;
}

function PostContentComponent({
  text,
  isShared = false,
  collapsedLines = 4,
  defaultExpanded = false,
}: PostContentProps) {
  const [expanded, setExpanded] = React.useState(defaultExpanded);
  const [isTruncated, setIsTruncated] = React.useState(false);
  const handleTextLayout = React.useCallback(
    (
      e: Parameters<
        NonNullable<React.ComponentProps<typeof Text>['onTextLayout']>
      >[0],
    ) => {
      setIsTruncated(e.nativeEvent.lines.length > collapsedLines);
    },
    [collapsedLines],
  );

  const content = (text ?? '').toString();
  const hasContent = content.trim().length > 0;

  if (!hasContent) return null;

  const textClassName = isShared
    ? 'text-base leading-6 text-app-muted-fg dark:text-app-muted-fg-dark'
    : 'text-base leading-6 text-app-fg dark:text-app-fg-dark';

  return (
    <View className="gap-1.5">
      {collapsedLines > 0 && (
        <Text
          className={`absolute inset-x-0 top-0 opacity-0 ${textClassName}`}
          style={{ includeFontPadding: false }}
          numberOfLines={collapsedLines + 1}
          onTextLayout={handleTextLayout}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {content}
        </Text>
      )}
      <Text
        numberOfLines={expanded ? undefined : collapsedLines}
        className={textClassName}
        style={{ includeFontPadding: false }}
      >
        {content}
      </Text>

      {collapsedLines > 0 && isTruncated && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          hitSlop={8}
          onPress={() => setExpanded((prev) => !prev)}
          className="self-start rounded-md px-1 py-0.5 active:opacity-70"
        >
          <Text className="text-xs font-semibold text-app-primary dark:text-sky-600">
            {expanded ? 'Thu gọn' : 'Xem thêm'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export const PostContent = React.memo(PostContentComponent);
