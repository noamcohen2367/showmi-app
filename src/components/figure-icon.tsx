import Svg, { Circle, Path } from 'react-native-svg';

import { Colors } from '@/constants/theme';

/**
 * The figure from showmi's logo: a head, two raised arms, a body.
 *
 * It is the app's own mark rather than a borrowed glyph, which is the whole
 * point of it — it replaces the green tick that used to sit on a watched
 * show, where a generic checkmark said "done" about something that is not a
 * task. A person standing under a light says the same thing in the product's
 * own language.
 *
 * Drawn rather than imported as an asset so it takes a colour at render time
 * and stays sharp at any size; it appears at 18px on a poster badge and at
 * 40px in an empty state.
 */
export function FigureIcon({
  size = 24,
  color = Colors.onImage,
}: {
  size?: number;
  color?: string;
}) {
  return (
    // A square viewBox with the figure inset from every edge, so the caller
    // can size it like any other icon without measuring the artwork.
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Circle cx="50" cy="26" r="13" fill={color} />
      {/* Arms and body as one stroked path: the V and the stem meet at a
          single point, and stroking them together is what rounds that joint
          the way the logo does. Two separate paths leave a notch. */}
      <Path
        d="M22 44 L50 68 L78 44 M50 64 L50 88"
        stroke={color}
        strokeWidth={15}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
