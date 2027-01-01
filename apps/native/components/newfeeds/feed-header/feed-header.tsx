import { feelingsUI } from '@repo/shared';
import React from 'react';
import {
  Modal,
  Pressable,
  View,
  type LayoutRectangle,
} from 'react-native';

import { FeedTabs } from './feed-tabs';
import type { FeedEmotion, FeedTab } from './types';
import { EmojiImage } from '~/components/ui/emoji-image';

type FeedHeaderProps = {
  tab: FeedTab;
  emotion: FeedEmotion;
  onTabChange: (tab: FeedTab) => void;
  onEmotionChange: (emotion: FeedEmotion) => void;
};

function FeedHeaderComponent({
  tab,
  emotion,
  onTabChange,
  onEmotionChange,
}: FeedHeaderProps) {
  const [pickerVisible, setPickerVisible] = React.useState(false);
  const [buttonLayout, setButtonLayout] =
    React.useState<LayoutRectangle | null>(null);

  const emotionButtonRef = React.useRef<View>(null);

  const emotionItems = React.useMemo(
    () => [
      { key: 'all' as const, emoji: '✨', value: 'all' as const, label: 'All' },
      ...feelingsUI.map((item) => ({
        key: item.type,
        emoji: item.emoji,
        value: item.type.toLowerCase() as FeedEmotion,
        label: item.name,
      })),
    ],
    [],
  );

  const selectedEmotionItem = React.useMemo(() => {
    if (emotion === 'all') {
      return { emoji: '✨', label: 'All' };
    }

    const mapped = emotionItems.find((item) => item.value === emotion);
    return mapped ?? { emoji: '✨', label: 'All' };
  }, [emotion, emotionItems]);

  const openPicker = React.useCallback(() => {
    if (pickerVisible) {
      setPickerVisible(false);
      return;
    }

    emotionButtonRef.current?.measureInWindow((x, y, width, height) => {
      setButtonLayout({ x, y, width, height });
      setPickerVisible(true);
    });
  }, [pickerVisible]);

  const closePicker = React.useCallback(() => {
    setPickerVisible(false);
  }, []);

  const pickerPositionStyle = React.useMemo(() => {
    if (!buttonLayout) {
      return {
        top: 80,
        right: 16,
      };
    }

    return {
      top: buttonLayout.y + buttonLayout.height + 8,
      left: Math.max(12, buttonLayout.x - 176),
    };
  }, [buttonLayout]);

  return (
    <>
      <View
        className="border-b border-app-border bg-app-bg px-4 dark:border-app-border-dark dark:bg-app-bg-dark"
        style={{ paddingTop: 8, paddingBottom: 8 }}
      >
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            <FeedTabs tab={tab} onChange={onTabChange} />
          </View>

          <Pressable
            ref={emotionButtonRef}
            testID="feed-emotion-filter-button"
            accessibilityRole="button"
            accessibilityLabel="Open emotion filter"
            onPress={openPicker}
            className={`h-11 w-11 items-center justify-center rounded-full border ${
              emotion === 'all'
                ? 'border-app-border bg-app-surface-elevated dark:border-app-border-dark dark:bg-app-surface-elevated-dark'
                : 'border-app-primary/40 bg-app-primary/10 dark:border-app-primary-dark/40 dark:bg-app-primary-dark/20'
            }`}
          >
            <EmojiImage emoji={selectedEmotionItem.emoji} size={22} />
          </Pressable>
        </View>

        <Modal
          transparent
          visible={pickerVisible}
          animationType="fade"
          onRequestClose={closePicker}
        >
          <Pressable
            accessible={false}
            className="flex-1 bg-black/5"
            onPress={closePicker}
          >
            <View
              className="absolute z-40 w-56 rounded-3xl border border-app-border bg-app-surface p-3 shadow-sm dark:border-app-border-dark dark:bg-app-surface-dark"
              style={pickerPositionStyle}
            >
              <View className="flex-row flex-wrap justify-between">
                {emotionItems.map((item) => {
                  const isSelected = emotion === item.value;

                  return (
                    <Pressable
                      key={item.key}
                      testID={`feed-emotion-option-${item.value}`}
                      onPress={() => {
                        onEmotionChange(item.value);
                        closePicker();
                      }}
                      className={`h-11 w-11 items-center justify-center rounded-full ${
                        isSelected
                          ? 'border border-app-primary bg-app-primary/15 dark:border-app-primary-dark dark:bg-app-primary-dark/20'
                          : 'bg-app-surface-elevated dark:bg-app-surface-elevated-dark'
                      }`}
                      accessibilityRole="button"
                      accessibilityLabel={item.label}
                    >
                      <EmojiImage emoji={item.emoji} size={24} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </Pressable>
        </Modal>
      </View>
    </>
  );
}

export const FeedHeader = React.memo(FeedHeaderComponent);
