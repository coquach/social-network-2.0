import { useFocusEffect } from '@react-navigation/native';
import React from 'react';
import { type LayoutChangeEvent, View } from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  NEWFEEDS_HEADER_BAR_HEIGHT,
  NewfeedsHeader,
} from '~/components/navigation/newfeeds-header';
import { getTabBarContentPadding } from '~/components/navigation/tab-bar-layout';
import { useTabBarAutoHide } from '~/components/navigation/use-tab-bar-auto-hide';
import { FeedHeader } from '~/components/newfeeds/feed-header';
import { appThemeColors } from '~/constants/theme';
import { FeedScrollProvider } from '~/contexts/feed-scroll-context';
import { useAppTheme } from '~/providers/theme-provider';
import {
  mapFeedEmotionToApiEmotion,
  useFeedFilterStore,
} from '~/store/feed-filter-store';

import { PersonalFeed } from '~/components/newfeeds/feed/personal-feed';
import { TrendingFeed } from '~/components/newfeeds/feed/trending-feed';

const TOP_THRESHOLD = 16;
const DELTA_THRESHOLD = 28;
const HEADER_SHOW_DURATION = 240;
const HEADER_HIDE_DURATION = 200;
const EMOTION_DEBOUNCE_MS = 200;
const ESTIMATED_FEED_HEADER_HEIGHT = 104;

export default function NewfeedsScreen() {
  const insets = useSafeAreaInsets();
  const { resolvedTheme } = useAppTheme();
  const { updateTabBarFromOffset } = useTabBarAutoHide();
  const colors = appThemeColors[resolvedTheme];

  const [totalHeaderHeight, setTotalHeaderHeight] = React.useState(
    insets.top + NEWFEEDS_HEADER_BAR_HEIGHT + ESTIMATED_FEED_HEADER_HEIGHT,
  );

  const headerTranslateY = useSharedValue(0);
  const headerOpacity = useSharedValue(1);
  const lastScrollY = useSharedValue(0);
  const accumulatedDelta = useSharedValue(0);
  const isHeaderHidden = useSharedValue(false);

  const [scrollEnabled, setScrollEnabled] = React.useState(true);
  const feedType = useFeedFilterStore((state) => state.feedType);
  const emotion = useFeedFilterStore((state) => state.emotion);
  const setFeedType = useFeedFilterStore((state) => state.setFeedType);
  const setEmotion = useFeedFilterStore((state) => state.setEmotion);

  const [debouncedEmotion, setDebouncedEmotion] = React.useState(() =>
    mapFeedEmotionToApiEmotion(emotion),
  );

  const selectedApiEmotion = React.useMemo(
    () => mapFeedEmotionToApiEmotion(emotion),
    [emotion],
  );

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedEmotion(selectedApiEmotion);
    }, EMOTION_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [selectedApiEmotion]);

  const feedScrollContextValue = React.useMemo(
    () => ({ scrollEnabled, setScrollEnabled }),
    [scrollEnabled],
  );

  useFocusEffect(
    React.useCallback(() => {
      headerTranslateY.value = 0;
      headerOpacity.value = 1;
      lastScrollY.value = 0;
      accumulatedDelta.value = 0;
      isHeaderHidden.value = false;
    }, [
      accumulatedDelta,
      headerOpacity,
      headerTranslateY,
      isHeaderHidden,
      lastScrollY,
    ]),
  );

  const handleHeaderLayout = React.useCallback((event: LayoutChangeEvent) => {
    const measured = Math.ceil(event.nativeEvent.layout.height);
    if (measured > 0) {
      setTotalHeaderHeight((prev) => (prev === measured ? prev : measured));
    }
  }, []);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      const nextOffset = Math.max(0, event.contentOffset.y);
      const delta = nextOffset - lastScrollY.value;
      lastScrollY.value = nextOffset;

      updateTabBarFromOffset(nextOffset);

      if (nextOffset <= TOP_THRESHOLD) {
        if (isHeaderHidden.value) {
          isHeaderHidden.value = false;
          headerTranslateY.value = withTiming(0, {
            duration: HEADER_SHOW_DURATION,
          });
          headerOpacity.value = withTiming(1, {
            duration: HEADER_SHOW_DURATION,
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

      if (!isHeaderHidden.value && accumulatedDelta.value > DELTA_THRESHOLD) {
        isHeaderHidden.value = true;
        accumulatedDelta.value = 0;
        headerTranslateY.value = withTiming(-totalHeaderHeight, {
          duration: HEADER_HIDE_DURATION,
        });
        headerOpacity.value = withTiming(0, {
          duration: HEADER_HIDE_DURATION,
        });
      } else if (
        isHeaderHidden.value &&
        accumulatedDelta.value < -DELTA_THRESHOLD
      ) {
        isHeaderHidden.value = false;
        accumulatedDelta.value = 0;
        headerTranslateY.value = withTiming(0, {
          duration: HEADER_SHOW_DURATION,
        });
        headerOpacity.value = withTiming(1, {
          duration: HEADER_SHOW_DURATION,
        });
      }
    },
  });

  const headerAnimatedStyle = useAnimatedStyle(() => ({
    opacity: headerOpacity.value,
    transform: [{ translateY: headerTranslateY.value }],
  }));

  const onTabChange = React.useCallback(
    (tab: 'trending' | 'personal') => {
      setFeedType(tab);
    },
    [setFeedType],
  );

  const onEmotionChange = React.useCallback(
    (nextEmotion: Parameters<typeof setEmotion>[0]) => {
      setEmotion(nextEmotion);
    },
    [setEmotion],
  );

  const contentContainerStyle = React.useMemo(
    () => ({
      paddingTop: totalHeaderHeight,
      paddingBottom: getTabBarContentPadding(insets.bottom),
      paddingHorizontal: 16,
    }),
    [insets.bottom, totalHeaderHeight],
  );

  return (
    <FeedScrollProvider value={feedScrollContextValue}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        {/* Fixed-layout Feed with paddingTop = totalHeaderHeight */}
        {feedType === 'trending' ? (
          <TrendingFeed
            mainEmotion={debouncedEmotion}
            onScroll={onScroll}
            scrollEnabled={scrollEnabled}
            contentContainerStyle={contentContainerStyle}
          />
        ) : (
          <PersonalFeed
            mainEmotion={debouncedEmotion}
            onScroll={onScroll}
            scrollEnabled={scrollEnabled}
            contentContainerStyle={contentContainerStyle}
          />
        )}

        {/* GPU-transformed Header Overlay */}
        <Animated.View
          onLayout={handleHeaderLayout}
          style={[
            {
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              zIndex: 20,
              backgroundColor: colors.background,
            },
            headerAnimatedStyle,
          ]}
        >
          <NewfeedsHeader />
          <FeedHeader
            tab={feedType}
            emotion={emotion}
            onTabChange={onTabChange}
            onEmotionChange={onEmotionChange}
          />
        </Animated.View>
      </View>
    </FeedScrollProvider>
  );
}
