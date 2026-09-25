import { StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';

import {
  MID_ALPHA,
  MID_LOCATION_RANGE,
  TOP_ALPHA,
  withAlpha,
} from '@/constants/gradient-palette';
import { Colors } from '@/constants/theme';
import { useGradientMotion } from '@/hooks/use-gradient-motion';

/**
 * Web needs a different rendering technique than iOS/Android
 * (`animated-gradient-background.tsx`) for the same animation — two
 * unrelated reasons, both hit as real crashes before landing on this:
 *
 * 1. React Native core's own gradient style (`experimental_backgroundImage`)
 *    is wired up for Android in this RN version but not for iOS, and
 *    react-native-web doesn't implement it at all — so it can't be the one
 *    shared technique across platforms.
 * 2. `expo-linear-gradient` + reanimated's `useAnimatedProps` (what the
 *    native file uses) crashes on web specifically: reanimated-web's
 *    fallback for animating non-style *props* on a plain component (not a
 *    Touchable) reaches into a `_touchableNode` ref that `LinearGradient`'s
 *    web implementation never sets, throwing
 *    `Cannot read properties of undefined (reading 'setAttribute')`.
 *    Animating a *style* prop instead avoids that code path entirely.
 *
 * So instead of `expo-linear-gradient`, this renders a plain `Animated.View`
 * whose `backgroundImage` **style** is a hand-built CSS `linear-gradient()`
 * string, recomputed every frame by `useAnimatedStyle`. That hits
 * react-native-web's normal (and correctly supported) DOM style-diffing
 * path — the same one every other animated style in this app already goes
 * through — so no native module and no prop-animation shim is involved.
 * `backgroundImage` isn't one of React Native's own style keys (that's
 * `experimental_backgroundImage`, unavailable on web per point 1 above), so
 * it's cast through as a raw CSS passthrough the same way `backdropFilter`
 * is elsewhere in this app's web nav chrome.
 */

export type AnimatedGradientBackgroundProps = ViewProps;

/**
 * Web implementation of `<AnimatedGradientBackground>` — see the file-level
 * comment above for why this can't share the native file's rendering code,
 * and the native file's doc comment for the overall component contract
 * (mount point, `pointerEvents`, single-layer design), which is identical
 * here. Unlike native, this one still animates: the jank that froze the
 * native gradient was measured on a phone, and the web build never had it.
 */
export function AnimatedGradientBackground({ style, ...rest }: AnimatedGradientBackgroundProps) {
  const progress = useGradientMotion();

  const animatedStyle = useAnimatedStyle(() => {
    const midLocation = interpolate(progress.value, [0, 1], MID_LOCATION_RANGE) * 100;
    const top = withAlpha(Colors.primary, interpolate(progress.value, [0, 1], TOP_ALPHA));
    const mid = withAlpha(Colors.primary, interpolate(progress.value, [0, 1], MID_ALPHA));

    return {
      // `backgroundColor` matters here, not just `backgroundImage`: CSS
      // paints a `background-image` *over* `background-color` on the same
      // element, and the gradient's own stops are semi-transparent
      // everywhere except its very last pixel — without an opaque
      // `backgroundColor` behind it, most of the gradient would composite
      // against whatever's further behind on the page (the browser's own
      // white) instead of `Colors.background`.
      backgroundColor: Colors.background,
      // `0deg` is bottom-to-top in CSS, matching the `start`/`end` flip on
      // the native implementation — see its comment for why the accent is
      // anchored to the bottom edge rather than the top. Keep the two in
      // step: the whole point of this file is that it looks identical to
      // the native one.
      backgroundImage: `linear-gradient(0deg, ${top} 0%, ${mid} ${midLocation}%, ${Colors.background} 100%)`,
    } as ViewStyle;
  });

  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none" {...rest}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, animatedStyle]} />
    </View>
  );
}
