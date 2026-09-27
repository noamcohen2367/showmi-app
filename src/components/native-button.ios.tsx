import { Button, Host, Image } from '@expo/ui/swift-ui';
import { buttonStyle, frame, tint } from '@expo/ui/swift-ui/modifiers';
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
 * glass material the rest of the system chrome uses. Hand-drawn buttons in a
 * glass OS are the thing that makes an app look like a web page.
 *
 * Three shapes, because the app needs three and not because SwiftUI has
 * them: `icon` is a bare circular symbol, `chip` a labelled pill that opens
 * something, and `prominent` the one filled call to action on a screen.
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
  width,
  height,
  onPress,
  accessibilityLabel,
  accessibilityState,
}: NativeButtonProps) {
  const color = tintColor ?? Colors.text;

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
    // `tint` colours the filled material on a prominent button and the
    // label on the others, which is why the two cases below also set the
    // symbol's own colour explicitly rather than relying on it.
    tint(variant === 'prominent' ? Colors.primaryButton : color),
  ];

  return (
    <View
      style={[styles.wrapper, { width, height }]}
      accessible
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={accessibilityState}>
      <Host style={StyleSheet.absoluteFill} matchContents={false}>
        <Button
          onPress={onPress}
          // `label` is only passed when there is one: a Button given an
          // empty string still reserves room for it, which turns an icon
          // button into a lopsided pill.
          {...(label ? { label } : {})}
          {...(label && labelSymbol ? { systemImage: labelSymbol } : {})}
          modifiers={[...modifiers, frame({ maxWidth: width, maxHeight: height })]}>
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
