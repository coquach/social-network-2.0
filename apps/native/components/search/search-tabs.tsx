import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';

import { appThemeColors } from '~/constants/theme';
import { cn } from '~/lib/cn';
import { useAppTheme } from '~/providers/theme-provider';

type Tab = 'users' | 'posts' | 'groups';

type Props = {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
};

const TABS: {
  id: Tab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  {
    id: 'users',
    label: 'Người dùng',
    icon: 'people-outline',
  },
  {
    id: 'posts',
    label: 'Bài viết',
    icon: 'document-text-outline',
  },
  {
    id: 'groups',
    label: 'Nhóm',
    icon: 'albums-outline',
  },
];

export function SearchTabs({ activeTab, onTabChange }: Props) {
  const { resolvedTheme } = useAppTheme();
  const colors = appThemeColors[resolvedTheme];

  return (
    <View className="px-4 pb-3 pt-1">
      <View className="flex-row rounded-2xl bg-app-surface-elevated/80 p-1 dark:bg-app-surface-elevated-dark/70">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;

          return (
            <Pressable
              key={tab.id}
              onPress={() => {
                Keyboard.dismiss();
                onTabChange(tab.id);
              }}
              className={cn(
                'flex-1 flex-row items-center justify-center gap-1 rounded-xl px-1.5 py-2.5',
                isActive && 'bg-app-surface shadow-sm dark:bg-app-surface-dark',
              )}
            >
              <Ionicons
                name={tab.icon}
                size={16}
                color={isActive ? colors.primary : colors.mutedForeground}
              />

              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
                className={cn(
                  'shrink text-[13px] font-semibold',
                  isActive
                    ? 'text-app-primary dark:text-app-primary-dark'
                    : 'text-app-muted-fg dark:text-app-muted-fg-dark',
                )}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export type { Tab };

export default React.memo(SearchTabs);
