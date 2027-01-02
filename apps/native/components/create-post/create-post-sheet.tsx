import {
  BottomSheetBackdrop,
  BottomSheetModal,
  useBottomSheetTimingConfigs,
} from '@gorhom/bottom-sheet';
import React from 'react';
import { View } from 'react-native';
import { Easing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appThemeColors } from '~/constants/theme';
import { useAppTheme } from '~/providers/theme-provider';

import { ComposerLayout } from './composer-layout';
import { CreatePostProvider } from './provider';
import { useCreatePostModal } from '@repo/shared/store/useCreatePostModal';

export function CreatePostSheet() {
  const { resolvedTheme } = useAppTheme();
  const colors = appThemeColors[resolvedTheme];
  const isOpen = useCreatePostModal((state) => state.isOpen);
  const groupId = useCreatePostModal((state) => state.groupId);
  const close = useCreatePostModal((state) => state.close);
  const insets = useSafeAreaInsets();
  const createPostRef = React.useRef<BottomSheetModal>(null);
  const hasOpenedRef = React.useRef(false);
  const snapPoints = React.useMemo(() => ['100%'], []);
  const animationConfigs = useBottomSheetTimingConfigs({
    duration: 320,
    easing: Easing.out(Easing.cubic),
  });

  React.useEffect(() => {
    if (isOpen) {
      hasOpenedRef.current = true;
      const frame = requestAnimationFrame(() => {
        createPostRef.current?.present();
      });

      return () => {
        cancelAnimationFrame(frame);
      };
    }

    if (!hasOpenedRef.current) {
      return;
    }

    createPostRef.current?.dismiss();
  }, [isOpen]);

  const renderBackdrop = React.useCallback(
    (props: any) => (
      <BottomSheetBackdrop
        {...props}
        opacity={0.35}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
    ),
    [],
  );

  const content = (
    <View className="flex-1 bg-app-bg dark:bg-app-bg-dark">
      <CreatePostProvider groupId={groupId}>
        <ComposerLayout onClose={close} />
      </CreatePostProvider>
    </View>
  );

  return (
    <BottomSheetModal
      ref={createPostRef}
      accessible={false}
      index={0}
      snapPoints={snapPoints}
      onDismiss={() => {
        hasOpenedRef.current = false;
        close();
      }}
      topInset={insets.top}
      keyboardBehavior="interactive"
      android_keyboardInputMode="adjustPan"
      enablePanDownToClose={false}
      enableDynamicSizing={false}
      animationConfigs={animationConfigs}
      backdropComponent={renderBackdrop}
      handleIndicatorStyle={{ backgroundColor: colors.mutedForeground }}
      backgroundStyle={{ borderRadius: 0, backgroundColor: colors.background }}
      onChange={(index) => {
        if (index < 0) {
          close();
        }
      }}
    >
      {content}
    </BottomSheetModal>
  );
}
