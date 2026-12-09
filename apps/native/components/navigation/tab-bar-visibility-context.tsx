import React from 'react';
import {
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

export const TAB_BAR_SHOW_DURATION = 260;
export const TAB_BAR_HIDE_DURATION = 240;

type TabBarVisibilityContextValue = {
  tabBarVisibility: SharedValue<number>;
  isTabBarHidden: SharedValue<boolean>;
  setIsVisible: (visible: boolean) => void;
};

const TabBarVisibilityContext =
  React.createContext<TabBarVisibilityContextValue | null>(null);

export function TabBarVisibilityProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const tabBarVisibility = useSharedValue(1);
  const isTabBarHidden = useSharedValue(false);

  const setIsVisible = React.useCallback(
    (visible: boolean) => {
      isTabBarHidden.value = !visible;
      tabBarVisibility.value = withTiming(visible ? 1 : 0, {
        duration: visible ? TAB_BAR_SHOW_DURATION : TAB_BAR_HIDE_DURATION,
      });
    },
    [isTabBarHidden, tabBarVisibility],
  );

  const value = React.useMemo(
    () => ({
      tabBarVisibility,
      isTabBarHidden,
      setIsVisible,
    }),
    [isTabBarHidden, setIsVisible, tabBarVisibility],
  );

  return (
    <TabBarVisibilityContext.Provider value={value}>
      {children}
    </TabBarVisibilityContext.Provider>
  );
}

export function useTabBarVisibility() {
  const context = React.useContext(TabBarVisibilityContext);

  if (!context) {
    throw new Error(
      'useTabBarVisibility must be used within TabBarVisibilityProvider',
    );
  }

  return context;
}
