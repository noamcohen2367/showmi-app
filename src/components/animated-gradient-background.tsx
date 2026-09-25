import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type ViewProps } from 'react-native';
// TEMPORARILY DISABLED — see "AMBIENT ANIMATION DISABLED" below.
// import Animated, { interpolate, useAnimatedProps } from 'react-native-reanimated';

import { MID_ALPHA, MID_LOCATION_RANGE, TOP_ALPHA, withAlpha } from '@/constants/gradient-palette';
import { Colors } from '@/constants/theme';
// TEMPORARILY DISABLED — see "AMBIENT ANIMATION DISABLED" below.
// import { useGradientMotion } from '@/hooks/use-gradient-motion';

/**
 * `expo-linear-gradient`'s `colors`/`locations` are plain component props,
 * not style props — `useAnimatedStyle` can't touch them. Wrapping it with
 * `createAnimatedComponent` lets `useAnimatedProps` drive them from a shared
 * value on the UI thread instead, same as any other worklet-animated value.
 * This genuinely works on iOS/Android: reanimated updates native props
 * through Fabric directly, with no DOM involved — see `.web.tsx` for why
 * the *web* build can't use this same technique on this component.
 */
// TEMPORARILY DISABLED — see "AMBIENT ANIMATION DISABLED" below.
// const AnimatedLinearGradient = Animated.createAnimatedComponent(LinearGradient);

/**
 * Where in the ambient loop the frozen gradient sits, while the animation is
 * disabled (see "AMBIENT ANIMATION DISABLED" below). 0.5 — the midpoint —
 * is the same still frame `useGradientMotion` picks under Reduce Motion.
 */
const FROZEN_PROGRESS = 0.5;

/** The value one of the palette's `[from, to]` ranges holds while frozen. */
function frozen([from, to]: readonly [number, number]) {
  return from + (to - from) * FROZEN_PROGRESS;
}

/**
 * The 3 gradient stops (top → middle → bottom), at a given point in the loop.
 * Marked `'worklet'` — called from inside `useAnimatedProps` when the
 * animation is restored, as well as plainly for the frozen path; see
 * `withAlpha`'s doc comment for why that's required on native.
 */
function stops(topAlpha: number, midAlpha: number) {
  'worklet';
  return [
    withAlpha(Colors.primary, topAlpha),
    withAlpha(Colors.primary, midAlpha),
    Colors.background,
  ] as const;
}

export type AnimatedGradientBackgroundProps = ViewProps;

/**
 * A full-bleed, ambiently-animated accent gradient meant to sit once behind
 * the entire app — never per-screen. Screens render on top of it with
 * transparent backgrounds, so it must be mounted above the router outlet, not
 * inside it, or it will simply remount/reset on every navigation.
 *
 * Purely decorative: `pointerEvents="none"` everywhere, so it never steals
 * taps from content or the tab bar rendered above it.
 *
 * iOS/Android only — Metro resolves this file for those platforms and
 * `animated-gradient-background.web.tsx` for web (see that file for why web
 * needs a different rendering technique for the exact same animation).
 *
 * This used to carry a whole light↔dark blending apparatus: two sets of
 * alphas, a `themeProgress` shared value, and a per-stop hue/alpha blend
 * written around a real `interpolateColor` bug with 8-digit hex inputs. All
 * of it existed to move between two palettes. There is one palette now, so
 * all of it is gone.
 *
 * There's still a plain solid-color backdrop behind the gradient. It's
 * load-bearing, not decoration: the gradient's own stops are semi-transparent
 * everywhere except the very last pixel of its bottom stop, so without an
 * opaque backdrop of its own, most of the gradient composites against
 * whatever happens to be further behind it — which on both platforms
 * defaults to white, not `Colors.background`.
 */
export function AnimatedGradientBackground({ style, ...rest }: AnimatedGradientBackgroundProps) {
  // ─── AMBIENT ANIMATION DISABLED (temporary, diagnostic) ──────────────
  // Frozen deliberately, to isolate how much of the Home screen's scroll
  // jank is this component. The gradient still renders — same stops, same
  // colors — it just no longer recomputes its `colors`/`locations` every
  // frame, so the full-screen shader is painted once instead of ~60×/second
  // forever.
  //
  // Frozen at the loop's midpoint (`FROZEN_PROGRESS = 0.5`), which is the
  // same still frame `useGradientMotion` already picks for Reduce Motion —
  // so this is a state the design was built to look correct in, not an
  // arbitrary one.
  //
  // What's lost while disabled: the 20s ambient drift. Nothing else.
  //
  // TO RESTORE: uncomment the block below and the 3 commented imports /
  // `AnimatedLinearGradient` at the top of this file, then swap the static
  // `LinearGradient` underneath for `AnimatedLinearGradient` with
  // `animatedProps`. Nothing else in the app references these.
  //
  // const progress = useGradientMotion();
  //
  // const animatedProps = useAnimatedProps(() => {
  //   'worklet';
  //   return {
  //     colors: stops(
  //       interpolate(progress.value, [0, 1], TOP_ALPHA),
  //       interpolate(progress.value, [0, 1], MID_ALPHA),
  //     ),
  //     locations: [0, interpolate(progress.value, [0, 1], MID_LOCATION_RANGE), 1] as const,
  //   };
  // });
  // ─────────────────────────────────────────────────────────────────────

  const colors = stops(frozen(TOP_ALPHA), frozen(MID_ALPHA));

  return (
    <View style={[StyleSheet.absoluteFill, style]} pointerEvents="none" {...rest}>
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: Colors.background }]}
      />
      <LinearGradient
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        colors={colors}
        locations={[0, frozen(MID_LOCATION_RANGE), 1]}
        // Bottom-to-top. `expo-linear-gradient` defaults to top-to-bottom,
        // which put the accent's strongest stop across the top of every
        // screen — directly behind each screen's header and the Home feed's
        // filter bar, which is exactly where content is densest. Running it
        // upwards instead anchors the color at the bottom edge, where the
        // tab bar sits and there is nothing to tint.
        //
        // Flipping the axis rather than reversing `colors` keeps stop 0 the
        // accent and stop 1 the background, so `locations` and every alpha
        // constant in `gradient-palette.ts` keep meaning what their names
        // say — including the contrast math, which is derived per stop.
        start={{ x: 0.5, y: 1 }}
        end={{ x: 0.5, y: 0 }}
      />
    </View>
  );
}
