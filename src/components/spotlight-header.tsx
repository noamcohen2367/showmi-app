import { StyleSheet, View, type ViewProps } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';

import { Colors } from '@/constants/theme';

/**
 * Two stage lights crossing on a dark ground — the profile screen's header.
 *
 * The same image the app icon is built on, and the reason the whole app is
 * dark: a beam is only a beam against black. Inverted for a light theme the
 * two lights become stains, which is why there is no light theme.
 *
 * Each beam is a plain triangle from a point above the top edge down past the
 * bottom, filled with a gradient that fades to nothing. That is the entire
 * trick — no blur, no shadow, no mask. A blurred beam would cost a real
 * offscreen pass on every frame the header is on screen, and looks the same.
 *
 * Purely decorative: it carries no information, and `pointerEvents="none"`
 * so it never takes a tap from the content laid over it.
 */
export function SpotlightHeader({ style, children, ...rest }: ViewProps) {
  return (
    <View style={[styles.container, style]} {...rest}>
      <Svg
        style={StyleSheet.absoluteFill}
        // `none` rather than a preserved aspect ratio: the beams should
        // stretch to whatever width the screen is, the way a light widens
        // across a bigger stage, instead of being letterboxed at the sides.
        preserveAspectRatio="none"
        viewBox="0 0 100 100"
        pointerEvents="none">
        <Defs>
          {/* Both gradients run down the beam, strongest where it leaves the
              lamp. The top stop is deliberately well under 1: a beam that
              starts opaque reads as a painted wedge rather than as light. */}
          <LinearGradient id="beamStart" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={Colors.magenta} stopOpacity={0.55} />
            <Stop offset="0.55" stopColor={Colors.magenta} stopOpacity={0.14} />
            <Stop offset="1" stopColor={Colors.magenta} stopOpacity={0} />
          </LinearGradient>
          <LinearGradient id="beamEnd" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={Colors.social} stopOpacity={0.55} />
            <Stop offset="0.55" stopColor={Colors.social} stopOpacity={0.14} />
            <Stop offset="1" stopColor={Colors.social} stopOpacity={0} />
          </LinearGradient>
        </Defs>

        {/* Both lamps sit above the top edge (y = -10) so the beams enter the
            frame already spreading, rather than appearing to start at it.
            They cross near the middle, which is where the avatar sits. */}
        <Polygon points="30,-10 -15,110 40,110" fill="url(#beamStart)" />
        <Polygon points="70,-10 60,110 115,110" fill="url(#beamEnd)" />
      </Svg>

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    // No background of its own: the app-wide gradient is already behind every
    // screen, and painting over it would put a visible seam where this header
    // ends.
    overflow: 'hidden',
  },
});
