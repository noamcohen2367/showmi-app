import { StyleSheet, View, type ViewProps } from 'react-native';

import { Colors } from '@/constants/theme';

export type AnimatedGradientBackgroundProps = ViewProps;

/**
 * Web's version of the app-wide gradient — see the native file for what it
 * is and why it no longer animates.
 *
 * A plain CSS `linear-gradient` rather than `expo-linear-gradient`, which
 * needed a whole separate rendering technique on web back when this was
 * animated. Now that it is two static colours, the browser's own gradient
 * is the shortest way to say it. `backgroundImage` is not one of React
 * Native's style keys, so it passes through react-native-web as raw CSS the
 * same way `backdropFilter` does in the web nav chrome.
 */
export function AnimatedGradientBackground({ style, ...rest }: AnimatedGradientBackgroundProps) {
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        // `180deg` is top-to-bottom in CSS, matching the native start/end.
        { backgroundImage: `linear-gradient(180deg, ${Colors.background}, ${Colors.backgroundDeep})` },
        style,
      ]}
      pointerEvents="none"
      {...rest}
    />
  );
}
