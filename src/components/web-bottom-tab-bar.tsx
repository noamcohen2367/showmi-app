import { type TabListProps } from 'expo-router/ui';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, MaxContentWidth, Spacing, WebBottomTabBarHeight } from '@/constants/theme';

/**
 * Narrow-viewport (mobile web, < `WebNavBreakpoint`) navigation chrome: a
 * floating bottom tab bar visually consistent with the native tab bars —
 * same 4 items, same active tint, on the flat `tabBar` surface.
 *
 * Floats inset from the screen edges with fully rounded ends, rather than
 * spanning the full width pinned to the bottom. That matches what iOS 26
 * does with the *native* bar on its own — see `app-tabs.tsx`, which is left
 * alone precisely because the OS already draws it this way there. This file
 * is the only place the shape has to be reproduced by hand.
 *
 * This component only supplies the *chrome* (positioning, background,
 * safe-area handling). The actual tab buttons are passed in as `children`
 * by `app-tabs.web.tsx` (each one a `<TabTrigger asChild><WebTabTrigger .../>
 * </TabTrigger>`) — see that file for why they have to be passed down
 * this way rather than rendered here directly.
 */
export function WebBottomTabBar({ children, style, ...rest }: TabListProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      {...rest}
      // `pointerEvents="box-none"` so the inset gutters either side of the
      // floating bar don't swallow clicks on the page beneath them — the
      // wrapper still spans the full width, but only the bar itself is solid
      // to the pointer now that it no longer fills that width.
      pointerEvents="box-none"
      style={[styles.wrapper, { paddingBottom: insets.bottom + FLOAT_INSET }, style]}>
      {/* Flat: a solid surface and a 1px edge, no glass and no backdrop
          blur — the same matte set as the sign-in and profile screens. */}
      <View style={[styles.bar, { height: WebBottomTabBarHeight }]}>
        <View style={styles.content}>{children}</View>
      </View>
    </View>
  );
}

/** How far the floating bar sits in from the screen's edges. */
const FLOAT_INSET = Spacing.three;

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: FLOAT_INSET,
    // Above the tab screen. The screen comes later in the tree and fills the
    // whole window (its bottom padding is inside its own box), so without
    // this it sat on top of the bar and swallowed every tap on it.
    zIndex: 10,
  },
  bar: {
    // Fully rounded: half the bar's own height, so the ends are true
    // semicircles at any height rather than a fixed radius that would stop
    // matching if `WebBottomTabBarHeight` changed.
    borderRadius: WebBottomTabBarHeight / 2,
    borderWidth: 1,
    borderColor: Colors.flatHairline,
    backgroundColor: Colors.tabBar,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  content: {
    flexDirection: 'row',
    width: '100%',
    paddingHorizontal: Spacing.two,
  },
});
