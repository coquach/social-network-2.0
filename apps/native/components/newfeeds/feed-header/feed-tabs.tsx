import React from 'react';
import { Pressable, Text, View } from 'react-native';

import type { FeedTab } from './types';

type FeedTabsProps = {
  tab: FeedTab;
  onChange: (tab: FeedTab) => void;
};

const feedTabs = [
  { value: 'trending', label: 'Xu hướng' },
  { value: 'personal', label: 'Cá nhân' },
] as const;

function FeedTabsBase({ tab, onChange }: FeedTabsProps) {
  return (
    <View className="w-full rounded-full bg-surface-secondary border border-border p-1">
      <View className="flex-row gap-1">
        {feedTabs.map(({ value, label }) => {
          const selected = value === tab;

          return (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => onChange(value)}
              className={`flex-1 items-center rounded-full px-3 py-2.5 ${
                selected ? 'bg-primary' : 'bg-transparent'
              }`}
            >
              <Text
                className={`text-sm ${
                  selected
                    ? 'text-primary-foreground font-semibold'
                    : 'text-muted-foreground font-medium'
                }`}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export const FeedTabs = React.memo(FeedTabsBase);
