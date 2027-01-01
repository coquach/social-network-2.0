import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

type CreatePostTabButtonProps = {
  isActive: boolean;
  onPress: () => void;
  onLongPress?: () => void;
};

export function CreatePostTabButton({
  isActive,
  onPress,
  onLongPress,
}: CreatePostTabButtonProps) {
  const progress = useSharedValue(isActive ? 1 : 0);

  React.useEffect(() => {
    progress.value = withTiming(isActive ? 1 : 0, {
      duration: 240,
      easing: Easing.out(Easing.cubic),
    });
  }, [isActive, progress]);

  const haloStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0.8, 1]),
    transform: [{ scale: interpolate(progress.value, [0, 1], [1, 1.05]) }],
  }));

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(progress.value, [0, 1], [0, -2]) },
      { scale: interpolate(progress.value, [0, 1], [1, 1.04]) },
    ],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${interpolate(progress.value, [0, 1], [0, 45])}deg` },
    ],
  }));

  return (
    <View className="items-center justify-center" style={{ width: 52, height: 52 }}>
      <Animated.View
        pointerEvents="none"
        style={[{ width: 52, height: 52 }, haloStyle]}
        className="absolute rounded-full bg-app-primary/12 dark:bg-app-primary-dark/16"
      />
      <Animated.View style={buttonStyle}>
        <Pressable
          testID="tab-create-post"
          accessibilityRole="button"
          accessibilityLabel="Tạo bài viết"
          onPress={onPress}
          onLongPress={onLongPress}
          disabled={isActive}
          className="items-center justify-center bg-app-primary dark:bg-app-primary-dark"
          style={{
            width: 48,
            height: 48,
            borderRadius: 18,
            boxShadow: '0 4px 10px rgba(14, 165, 233, 0.28)',
          }}
        >
          <Animated.View style={iconStyle}>
            <Ionicons name="add" size={22} color="#ffffff" />
          </Animated.View>
          <View
            pointerEvents="none"
            className="absolute rounded-full bg-white/80"
            style={{ width: 6, height: 6, bottom: 6, right: 6 }}
          />
        </Pressable>
      </Animated.View>
    </View>
  );
}
