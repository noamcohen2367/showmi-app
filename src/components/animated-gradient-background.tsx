import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { Colors } from '@/constants/theme';

export type AnimatedGradientBackgroundProps = ViewProps;

/**
 * The full-bleed gradient behind the whole app.
 *
 * Mounted in the root layout for stack screens, **and again inside each of
 * the four tab screens**. That second part reads like duplication and is
 * not.
 *
 * `react-native-screens`' native tabs host paints its own container with
 * `UIColor.systemBackgroundColor` — opaque black under a dark appearance —
 * and `expo-router`'s `NativeTabs` exposes no `nativeContainerStyle` to
 * override it, though its native *stack* does. So the root-level instance
 * sits behind that host and is invisible on every tab; only a copy mounted
 * inside a tab screen is in front of it.
 *
 * Screens render on top of it with transparent containers; a screen that
 * paints its own background hides it.
 *
 * Purely decorative: `pointerEvents="none"`, so it never takes a tap from
 * the content or the tab bar above it.
 *
 * It no longer animates, and the name is the last trace of when it did.
 * There were two moving parts and both are gone: a light↔dark crossfade,
 * removed when the app stopped having two palettes, and a twenty-second
 * ambient drift, frozen on a real device because it cost enough of the UI
 * thread's per-frame budget to make scrolling stutter. What is left is two
 * colours Noam picked, which is also why there is no alpha maths here any
 * more — see `gradient-palette.ts`.
 */
export function AnimatedGradientBackground({ style, ...rest }: AnimatedGradientBackgroundProps) {
  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none" {...rest}>
      <LinearGradient
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        // Four stops: the logo's two hues at the corners, Noam's two darks
        // along the spine between them. The hue shift is what makes it read
        // as the brand rather than as a grey ramp, and the spine is what
        // keeps it a background rather than a picture.
        colors={[
          Colors.backgroundTintStart,
          Colors.background,
          Colors.backgroundDeep,
          Colors.backgroundTintEnd,
        ]}
        locations={[0, 0.3, 0.72, 1]}
        // Diagonal, not vertical. Vertically these read as four bands; run
        // corner to corner and the same stops read as one wash.
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />
    </View>
  );
}
