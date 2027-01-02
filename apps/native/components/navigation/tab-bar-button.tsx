import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring
} from 'react-native-reanimated';

type TabBarButtonProps = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  avatarUrl?: string | null;
  activeColor: string;
  inactiveColor: string;
  isFocused: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  testID?: string;
};

export function TabBarButton({
  label,
  icon,
  avatarUrl,
  activeColor,
  inactiveColor,
  isFocused,
  onPress,
  onLongPress,
  testID,
}: TabBarButtonProps) {
  const progress = useSharedValue(isFocused ? 1 : 0);

  useEffect(() => {
    // Sử dụng withSpring để tạo độ nảy mượt mà, tự nhiên
    progress.value = withSpring(isFocused ? 1 : 0, {
      damping: 12, // Độ cản (càng thấp càng nảy nhiều)
      stiffness: 150, // Độ cứng của lò xo (càng cao tốc độ nảy càng nhanh)
      mass: 1, // Khối lượng
    });
  }, [isFocused, progress]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(progress.value, [0, 1], [1, 1.05]) },
    ],
  }));

  const labelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0.72, 1]),
  }));
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isFocused }}
      onPress={onPress}
      onLongPress={onLongPress}
      className="min-w-0 flex-1 items-center justify-center px-0.5"
      style={{ gap: 2 }}
    >
      <View className="items-center justify-center" style={{ height: 22 }}>
        <Animated.View style={iconStyle}>
          {avatarUrl ? (
            <View
              className="overflow-hidden rounded-full"
              style={{
                width: 22,
                height: 22,
                borderWidth: 1.5,
                borderColor: isFocused ? activeColor : inactiveColor,
              }}
            >
              <Image
                source={{ uri: avatarUrl }}
                resizeMode="cover"
                style={{ height: '100%', width: '100%' }}
              />
            </View>
          ) : (
            <Ionicons
              name={icon}
              size={21}
              color={isFocused ? activeColor : inactiveColor}
            />
          )}
        </Animated.View>
      </View>
      <Animated.View style={labelStyle} className="w-full">
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          maxFontSizeMultiplier={1.05}
          style={{ fontSize: 10, lineHeight: 12, includeFontPadding: false }}
          className={`text-center font-semibold ${
            isFocused
              ? 'text-app-primary dark:text-app-primary-dark'
              : 'text-app-muted-fg dark:text-app-muted-fg-dark'
          }`}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
