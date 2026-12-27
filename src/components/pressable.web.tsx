import {
  Pressable as RNPressable,
  StyleSheet,
  View,
  type Insets,
  type PressableProps,
} from 'react-native';

export type { PressableProps } from 'react-native';

function toInsets(slop: PressableProps['hitSlop']): Insets | null {
  if (slop == null) return null;
  if (typeof slop === 'number')
    return slop > 0 ? { top: slop, bottom: slop, left: slop, right: slop } : null;
  return slop;
}

/**
 * react-native-web ignores `hitSlop`, so on the web build every small icon
 * button was exactly as large as its glyph — a 17px clear button, a 20px
 * bookmark. This honours it the way native does: a transparent layer inside
 * the pressable, overhanging its edges by the slop. It is a child, so a touch
 * on it presses the button; it is absolutely positioned, so nothing around
 * the button moves.
 */
// No `forwardRef`: in React 19 `ref` is an ordinary prop and arrives in
// `rest`, so it reaches the real pressable untouched.
export function Pressable({ hitSlop, children, ...rest }: PressableProps) {
  const insets = toInsets(hitSlop);
  if (!insets) {
    return <RNPressable {...rest}>{children}</RNPressable>;
  }

  const overhang = {
    top: -(insets.top ?? 0),
    bottom: -(insets.bottom ?? 0),
    left: -(insets.left ?? 0),
    right: -(insets.right ?? 0),
  };

  return (
    <RNPressable {...rest}>
      {(state) => (
        <>
          <View aria-hidden style={[styles.slop, overhang]} />
          {typeof children === 'function' ? children(state) : children}
        </>
      )}
    </RNPressable>
  );
}

const styles = StyleSheet.create({
  slop: {
    position: 'absolute',
  },
});
