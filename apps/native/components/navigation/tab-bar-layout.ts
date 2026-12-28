export const TAB_BAR_HEIGHT = 60;
export const ASSISTANT_FAB_SIZE = 48;

export function getTabBarBottomOffset(bottomInset: number) {
  return Math.max(bottomInset, 8);
}

export function getTabBarContentPadding(bottomInset: number) {
  return TAB_BAR_HEIGHT + getTabBarBottomOffset(bottomInset) + 16;
}

export function getAssistantFabBottomOffset(bottomInset: number, hasTabBar: boolean) {
  return getTabBarBottomOffset(bottomInset) + (hasTabBar ? TAB_BAR_HEIGHT : 0) + 8;
}
