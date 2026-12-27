import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, StyleSheet, View } from 'react-native';

import { Pressable } from './pressable';

import { ThemedText } from './themed-text';

import { Colors, Radius, Spacing } from '@/constants/theme';

import type { NativeButtonProps } from './native-button.shared';

export type { NativeButtonProps };

/**
 * Android and web fallback for `native-button.ios.tsx`.
 *
 * There is no SwiftUI here and no glass material, so this draws the same
 * three shapes by hand. It is deliberately plain: the iOS file is where the
 * platform does the work, and a fallback that tries to imitate glass with
 * gradients would look worse than one that does not try.
 *
 * SF Symbol names do not exist off Apple's platforms, so `systemImage` is
 * mapped to the nearest Ionicon by the caller-facing names the app actually
 * uses. An unmapped symbol falls back to a neutral dot rather than throwing.
 */
const IONICON: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
  bell: 'notifications-outline',
  'line.3.horizontal.decrease': 'options-outline',
  gearshape: 'settings-outline',
  ticket: 'ticket-outline',
  bookmark: 'bookmark-outline',
  'bookmark.fill': 'bookmark',
  'chevron.down': 'chevron-down',
};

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
  const prominent = variant === 'prominent';
  const color = prominent ? Colors.onPrimary : (tintColor ?? Colors.text);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={accessibilityState}
      // Web only: a 40px icon button falls short of 44; make up the rest.
      hitSlop={Platform.OS === 'web' && width && width < 44 ? (44 - width) / 2 : undefined}
      style={({ pressed }) => [
        styles.base,
        variant === 'icon' ? styles.icon : styles.labelled,
        // The fallback has no `controlSize`, so the extra room is spelled
        // out. Kept close to what iOS's `large` works out to.
        size === 'large' && styles.roomy,
        {
          width,
          height,
          backgroundColor: prominent ? Colors.primaryButton : Colors.backgroundElement,
        },
        pressed && styles.pressed,
      ]}>
      {label ? (
        <View style={styles.row}>
          {labelSymbol ? (
            <Ionicons name={IONICON[labelSymbol] ?? 'ellipse-outline'} size={13} color={color} />
          ) : null}
          <ThemedText type="smallBold" style={[{ color }, fontSize ? { fontSize } : null]}>
            {label}
          </ThemedText>
        </View>
      ) : (
        <Ionicons
          name={(systemImage && IONICON[systemImage]) ?? 'ellipse-outline'}
          size={20}
          color={color}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    borderRadius: Radius.pill,
    padding: Spacing.two,
  },
  labelled: {
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
  },
  roomy: {
    paddingHorizontal: Spacing.four + Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  pressed: {
    opacity: 0.7,
  },
});
