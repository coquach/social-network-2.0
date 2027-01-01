import { AntDesign } from "@expo/vector-icons";
import { useAuth } from "@clerk/expo";
import React from "react";
import { Keyboard, Pressable, View } from "react-native";
import { usePathname, useSegments } from "expo-router";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAssistantStore } from "@repo/shared";
import { AssistantChatModal } from "~/components/chatbot/assistant-chat-modal";
import {
  ASSISTANT_FAB_SIZE,
  getAssistantFabBottomOffset,
} from "~/components/navigation/tab-bar-layout";
import { useTabBarVisibility } from "~/components/navigation/tab-bar-visibility-context";
import { useAppTheme } from "~/providers/theme-provider";
import { getItem, setItem } from "~/utils/storage";

const BUBBLE_MARGIN = 12;
const SNAP_SPRING = {
  damping: 17,
  stiffness: 220,
};
const BUBBLE_POSITION_STORAGE_KEY = "assistant-bubble-position:v2";

type SavedBubblePosition = {
  x: number;
  y: number;
};

const clamp = (value: number, min: number, max: number) => {
  return Math.min(Math.max(value, min), max);
};

const isAllowedPathname = (pathname: string): boolean => {
  if (!pathname) {
    return false;
  }

  if (pathname.startsWith("/chat")) {
    return false;
  }

  return (
    pathname.startsWith("/newfeeds") ||
    pathname.startsWith("/groups") ||
    pathname.startsWith("/sentiment") ||
    pathname.startsWith("/profile")
  );
};

export function AssistantOverlay() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [routeGroup] = useSegments();
  const hasTabBar = routeGroup === "(main)";
  const { tabBarVisibility } = useTabBarVisibility();
  const { isLoaded, isSignedIn } = useAuth();
  const { colors } = useAppTheme();
  const [overlaySize, setOverlaySize] = React.useState({ width: 0, height: 0 });
  const [isKeyboardVisible, setIsKeyboardVisible] = React.useState(false);
  const [isSheetOpen, setIsSheetOpen] = React.useState(false);

  const isAuthenticated = isLoaded && isSignedIn;
  const canRenderBubble = isAuthenticated && isAllowedPathname(pathname);
  const lastHandledSeqRef = React.useRef(0);
  const openRequestSeq = useAssistantStore((s) => s.openRequestSeq);
  const pendingProactiveContext = useAssistantStore((s) => s.pendingProactiveContext);
  const hasPendingProactiveOpen =
    Boolean(pendingProactiveContext) && openRequestSeq > lastHandledSeqRef.current;
  const canRenderOverlay =
    isAuthenticated && (canRenderBubble || isSheetOpen || hasPendingProactiveOpen);
  const shouldShowBubble = canRenderBubble && !isKeyboardVisible && !isSheetOpen;

  React.useEffect(() => {
    if (isAuthenticated && hasPendingProactiveOpen) {
      lastHandledSeqRef.current = openRequestSeq;
      setIsSheetOpen(true);
    }
  }, [isAuthenticated, hasPendingProactiveOpen, openRequestSeq]);

  const bottomOffset = getAssistantFabBottomOffset(insets.bottom, hasTabBar);
  const minX = Math.min(0, ASSISTANT_FAB_SIZE + BUBBLE_MARGIN * 2 - overlaySize.width);
  const minY = Math.min(
    0,
    Math.max(insets.top + 6, BUBBLE_MARGIN) + ASSISTANT_FAB_SIZE + bottomOffset - overlaySize.height,
  );

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const bubbleScale = useSharedValue(1);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const gestureDistance = useSharedValue(0);
  const gestureStartedAt = useSharedValue(0);

  React.useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => {
      setIsKeyboardVisible(true);
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      setIsKeyboardVisible(false);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  React.useEffect(() => {
    let isMounted = true;

    const loadPosition = async () => {
      const raw = await getItem(BUBBLE_POSITION_STORAGE_KEY);
      if (!raw || !isMounted) {
        return;
      }

      try {
        const parsed = JSON.parse(raw) as SavedBubblePosition;
        if (typeof parsed.x !== "number" || typeof parsed.y !== "number") {
          return;
        }

        translateX.value = parsed.x < 0 ? minX : 0;
        translateY.value = clamp(parsed.y, minY, 0);
      } catch (error) {
        console.error("[assistant] failed to parse bubble position:", error);
      }
    };

    void loadPosition();

    return () => {
      isMounted = false;
    };
  }, [minX, minY, translateX, translateY]);

  const persistPosition = React.useCallback((x: number, y: number) => {
    const payload: SavedBubblePosition = { x, y };
    void setItem(BUBBLE_POSITION_STORAGE_KEY, JSON.stringify(payload));
  }, []);

  const openSheet = React.useCallback(() => {
    setIsSheetOpen(true);
  }, []);

  const panGesture = React.useMemo(() => {
    return Gesture.Pan()
      .onBegin(() => {
        startX.value = translateX.value;
        startY.value = translateY.value;
        gestureDistance.value = 0;
        gestureStartedAt.value = Date.now();
        bubbleScale.value = withSpring(1.05, SNAP_SPRING);
      })
      .onUpdate((event) => {
        const nextX = Math.min(
          Math.max(startX.value + event.translationX, minX),
          0,
        );
        const nextY = Math.min(
          Math.max(startY.value + event.translationY, minY),
          0,
        );

        translateX.value = nextX;
        translateY.value = nextY;
        gestureDistance.value = Math.abs(event.translationX) + Math.abs(event.translationY);
      })
      .onFinalize(() => {
        const durationMs = Date.now() - gestureStartedAt.value;
        const isTap = gestureDistance.value < 8 && durationMs < 220;

        if (isTap) {
          scheduleOnRN(openSheet);
          bubbleScale.value = withSpring(1, SNAP_SPRING);
          return;
        }

        const targetX = translateX.value < minX / 2 ? minX : 0;
        const targetY = Math.min(Math.max(translateY.value, minY), 0);

        translateX.value = withSpring(targetX, SNAP_SPRING, (finished) => {
          if (finished) {
            scheduleOnRN(persistPosition, targetX, targetY);
          }
        });
        translateY.value = withSpring(targetY, SNAP_SPRING);
        bubbleScale.value = withSpring(1, SNAP_SPRING);
      });
  }, [
    bubbleScale,
    gestureDistance,
    gestureStartedAt,
    minX,
    minY,
    openSheet,
    persistPosition,
    startX,
    startY,
    translateX,
    translateY,
  ]);

  const bubbleStyle = useAnimatedStyle(() => {
    const visibility = hasTabBar ? tabBarVisibility.value : 1;
    return {
      opacity: visibility,
      pointerEvents: visibility > 0.1 ? "auto" : "none",
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value + (1 - visibility) * 24 },
        { scale: bubbleScale.value },
      ],
    };
  });

  if (!canRenderOverlay) {
    return null;
  }

  return (
    <>
      {shouldShowBubble ? (
        <View
          pointerEvents="box-none"
          className="absolute inset-0 z-[60]"
          onLayout={({ nativeEvent: { layout } }) => setOverlaySize({
            width: layout.width,
            height: layout.height,
          })}
        >
          <GestureDetector gesture={panGesture}>
            <Animated.View
              className="absolute"
              style={[{ right: BUBBLE_MARGIN, bottom: bottomOffset }, bubbleStyle]}
            >
              <Pressable
                testID="assistant-fab-button"
                accessibilityRole="button"
                accessibilityLabel="Mở trợ lý AI"
                onAccessibilityTap={openSheet}
                className="items-center justify-center rounded-full"
                style={{
                  width: ASSISTANT_FAB_SIZE,
                  height: ASSISTANT_FAB_SIZE,
                  backgroundColor: colors.primary,
                  boxShadow: "0 3px 10px rgba(15, 23, 42, 0.16)",
                }}
              >
                <AntDesign name="robot" size={22} color="#ffffff" />
              </Pressable>
            </Animated.View>
          </GestureDetector>
        </View>
      ) : null}

      <AssistantChatModal
        visible={isSheetOpen}
        onClose={() => {
          setIsSheetOpen(false);
        }}
      />
    </>
  );
}
