import { useFocusEffect } from '@react-navigation/native';
import React from 'react';
import {
  useAnimatedScrollHandler,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  TAB_BAR_HIDE_DURATION,
  TAB_BAR_SHOW_DURATION,
  useTabBarVisibility,
} from './tab-bar-visibility-context';

const TOP_THRESHOLD = 16;
const DELTA_THRESHOLD = 28;

export function useTabBarAutoHide() {
  const { tabBarVisibility, isTabBarHidden, setIsVisible } =
    useTabBarVisibility();
  const lastOffsetY = useSharedValue(0);
  const accumulatedDelta = useSharedValue(0);

  useFocusEffect(
    React.useCallback(() => {
      lastOffsetY.value = 0;
      accumulatedDelta.value = 0;
      setIsVisible(true);

      return () => {
        setIsVisible(true);
      };
    }, [accumulatedDelta, lastOffsetY, setIsVisible]),
  );

  const updateTabBarFromOffset = React.useCallback(
    (offsetY: number) => {
      'worklet';
      const nextOffset = Math.max(0, offsetY);
      const delta = nextOffset - lastOffsetY.value;
      lastOffsetY.value = nextOffset;

      if (nextOffset <= TOP_THRESHOLD) {
        if (isTabBarHidden.value) {
          isTabBarHidden.value = false;
          tabBarVisibility.value = withTiming(1, {
            duration: TAB_BAR_SHOW_DURATION,
          });
        }
        accumulatedDelta.value = 0;
        return;
      }

      if (
        (delta > 0 && accumulatedDelta.value < 0) ||
        (delta < 0 && accumulatedDelta.value > 0)
      ) {
        accumulatedDelta.value = delta;
      } else {
        accumulatedDelta.value += delta;
      }

      if (!isTabBarHidden.value && accumulatedDelta.value > DELTA_THRESHOLD) {
        isTabBarHidden.value = true;
        accumulatedDelta.value = 0;
        tabBarVisibility.value = withTiming(0, {
          duration: TAB_BAR_HIDE_DURATION,
        });
      } else if (
        isTabBarHidden.value &&
        accumulatedDelta.value < -DELTA_THRESHOLD
      ) {
        isTabBarHidden.value = false;
        accumulatedDelta.value = 0;
        tabBarVisibility.value = withTiming(1, {
          duration: TAB_BAR_SHOW_DURATION,
        });
      }
    },
    [accumulatedDelta, isTabBarHidden, lastOffsetY, tabBarVisibility],
  );

  const handleScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      updateTabBarFromOffset(event.contentOffset.y);
    },
  });

  return {
    updateTabBarFromOffset,
    handleScroll,
  };
}
