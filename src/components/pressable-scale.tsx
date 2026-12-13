import { Pressable, type PressableProps, type ViewStyle, type StyleProp } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** How far a card sinks while held. Small on purpose — see below. */
const PRESSED_SCALE = 0.97;

/**
 * Down fast enough to feel like a response, up slowly enough to be seen.
 *
 * Both were a third longer and read as lag rather than as feedback — a
 * press animation is only doing its job while it is faster than the user's
 * own sense of having touched something.
 */
const DOWN_MS = 60;
const UP_MS = 110;

type PressableScaleProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** How far to sink. Lower for big surfaces, which need less to read. */
  scale?: number;
};

/**
 * A `Pressable` that gives under the finger and springs back.
 *
 * Replaces the `opacity: 0.7` this app used everywhere for the same job.
 * Fading a poster says "this is disabled"; scaling it says "this is a thing
 * you are touching", which is what a press actually is. On artwork the
 * difference is stark — a dimmed poster reads as unavailable.
 *
 * The scale is deliberately slight. At 0.97 a card is not visibly smaller,
 * it is *pressed*; below about 0.93 it starts to look like it is being
 * thrown away from the reader, which is a different and wrong message.
 *
 * Driven on the UI thread, so it keeps tracking while the list behind it is
 * still settling from a scroll — the case where a JS-driven press state
 * visibly lags the finger.
 *
 * Honours Reduce Motion, where it simply does not scale. That setting exists
 * partly for people whose symptoms are triggered by exactly this kind of
 * small, repeated movement.
 */
export function PressableScale({
  style,
  scale = PRESSED_SCALE,
  onPressIn,
  onPressOut,
  ...rest
}: PressableScaleProps) {
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: withTiming(1 - (1 - scale) * pressed.value, {
          duration: pressed.value === 1 ? DOWN_MS : UP_MS,
          reduceMotion: ReduceMotion.System,
        }),
      },
    ],
  }));

  return (
    <AnimatedPressable
      // The caller's own handlers still run: this adds to them rather than
      // replacing them, so a card can scale *and* do whatever else it did.
      onPressIn={(event) => {
        pressed.value = 1;
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        pressed.value = 0;
        onPressOut?.(event);
      }}
      style={[style, animatedStyle]}
      {...rest}
    />
  );
}
