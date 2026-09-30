import { Button, Host, Image } from '@expo/ui/swift-ui';
import { buttonStyle, controlSize, font, tint } from '@expo/ui/swift-ui/modifiers';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { StyleSheet, View } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

import { Colors } from '@/constants/theme';

import type { NativeButtonProps } from './native-button.shared';

export type { NativeButtonProps };

/**
 * Whether iOS will draw a real glass button.
 *
 * `'glass'` and `'glassProminent'` are iOS 26+ only. Asking for them on an
 * older system is not a crash, but it is a silent nothing — so the style is
 * chosen rather than assumed, and older devices get the bordered button
 * they can actually draw.
 */
const GLASS = isLiquidGlassAvailable();

/**
 * A real SwiftUI button.
 *
 * Native rather than a `Pressable` (which Metro still resolves for Android
 * and web, from `native-button.tsx`) so it brings the platform's own press
 * behaviour, symbol animation, haptics, Dynamic Type and — on iOS 26 — the
 * glass material the rest of the system chrome uses.
 *
 * Three shapes, because the app needs three and not because SwiftUI has
 * them: `icon` is a bare circular symbol, `chip` a labelled pill that opens
 * something, and `prominent` the one filled call to action on a screen.
 *
 * ## Sizing, which is where this first went wrong
 *
 * A `Host` is a native view with no intrinsic size of its own unless it is
 * told to take one. The first version pinned it with `absoluteFill` inside a
 * wrapper — which works when the caller gives both a width and a height, and
 * collapses the wrapper to zero width when it does not. A row of chips given
 * only a height therefore rendered stacked on top of each other.
 *
 * So: a button with both dimensions fills a wrapper of that size, and one
 * given only a height asks SwiftUI to report its natural width back up
 * through `matchContents`. A label is as wide as its text, which is not a
 * number this side of the bridge knows.
 *
 * `colorScheme` is stated rather than inherited. The app is dark-only and
 * says so in `app.json`, but a hosted SwiftUI tree resolving its material
 * against the wrong appearance is exactly how glass comes out looking like
 * a flat grey patch.
 *
 * Layout direction needs no such help — `Host` defaults it from
 * `I18nManager`, so a label and its symbol order themselves right-to-left
 * on their own.
 *
 * The accessibility label sits on the React Native wrapper rather than
 * inside the SwiftUI tree. VoiceOver reaches the hosted view as one element,
 * and naming it here is what stops a row of these being read out as
 * identical "button"s.
 */
export function NativeButton({
  label,
  systemImage,
  labelSymbol,
  variant = 'icon',
  tintColor,
  size = 'regular',
  fontSize,
  width,
  height,
  onPress,
  accessibilityLabel,
  accessibilityState,
}: NativeButtonProps) {
  const color = tintColor ?? Colors.text;

  // Both dimensions known: the wrapper is the size, and the host fills it.
  // Otherwise SwiftUI measures itself and reports back.
  const fixed = width !== undefined && height !== undefined;

  const modifiers = [
    buttonStyle(
      variant === 'prominent'
        ? GLASS
          ? 'glassProminent'
          : 'borderedProminent'
        : GLASS
          ? 'glass'
          : 'bordered',
    ),
    // Colours the filled material on a prominent button, and the label on
    // the others — which is why the icon below also sets its own colour
    // rather than relying on it.
    tint(variant === 'prominent' ? Colors.primaryButton : color),
    controlSize(size),
    // Only when asked. Without it the button takes the platform's own size,
    // which is what almost every button in the app should do.
    ...(fontSize ? [font({ size: fontSize, weight: 'semibold' })] : []),
  ];

  return (
    <View
      style={fixed ? [styles.wrapper, { width, height }] : undefined}
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={accessibilityState}>
      <Host
        style={fixed ? StyleSheet.absoluteFill : { height }}
        matchContents={fixed ? false : { horizontal: true, vertical: height === undefined }}
        colorScheme="dark">
        <Button
          onPress={onPress}
          // Only passed when there is one: a Button given an empty string
          // still reserves room for it, which turns an icon button into a
          // lopsided pill.
          {...(label ? { label } : {})}
          {...(label && labelSymbol ? { systemImage: labelSymbol } : {})}
          modifiers={modifiers}>
          {label ? undefined : (
            <Image systemName={systemImage as SFSymbol} size={20} color={color} />
          )}
        </Button>
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
