import { useEffect } from 'react';
import { AppState } from 'react-native';
import {
  cancelAnimation,
  Easing,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { LOOP_LEG_DURATION_MS } from '@/constants/gradient-palette';

/**
 * Drives `<AnimatedGradientBackground>`'s ambient clock.
 *
 * It used to return a second value too — `themeProgress`, the light↔dark
 * crossfade. The app has one palette now, so there is nothing to cross-fade
 * between and the hook returns the loop alone.
 *
 * Identical on every platform — reanimated shared values and worklets behave
 * the same on native and web — so both gradient implementations call this and
 * only differ in how they turn the number into a rendered gradient.
 */
export function useGradientMotion() {
  const reduceMotionEnabled = useReducedMotion();

  const progress = useSharedValue(0);

  useEffect(() => {
    // Reduce Motion: freeze on one static (and still visually pleasant)
    // frame rather than animating at all.
    if (reduceMotionEnabled) {
      cancelAnimation(progress);
      progress.value = 0.5;
      return;
    }

    const start = () => {
      progress.value = withRepeat(
        withTiming(1, { duration: LOOP_LEG_DURATION_MS, easing: Easing.inOut(Easing.ease) }),
        -1, // repeat indefinitely
        true, // ...reversing each leg, i.e. a 0→1→0 ping-pong
      );
    };
    const stop = () => cancelAnimation(progress);

    start();

    // "For as long as the app is in the foreground": nothing is visible
    // while backgrounded, so pause the animation there instead of burning
    // cycles, and resume on return.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
      else stop();
    });

    return () => {
      stop();
      subscription.remove();
    };
  }, [reduceMotionEnabled, progress]);

  return progress;
}
