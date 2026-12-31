import React from 'react';
import { View } from 'react-native';

import { cn } from '~/lib/cn';

type Props = {
  count?: number;
};

function SkeletonBlock({ className }: { className?: string }) {
  return (
    <View
      className={cn(
        'animate-pulse bg-slate-200 dark:bg-slate-800/80',
        className,
      )}
    />
  );
}

export function SearchLoading({ count = 5 }: Props) {
  return (
    <View className="gap-3 px-5 py-4">
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          className="rounded-[20px] bg-app-surface/90 px-3 py-3 dark:bg-app-surface-dark/90"
        >
          <View className="flex-row items-center gap-3">
            <SkeletonBlock className="h-11 w-11 rounded-full" />
            <View className="flex-1 gap-1.5">
              <SkeletonBlock className="h-4 w-3/4 rounded" />
              <SkeletonBlock className="h-3 w-1/2 rounded" />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export default React.memo(SearchLoading);
