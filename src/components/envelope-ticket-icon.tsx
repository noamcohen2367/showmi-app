import Svg, { Line, Path, Rect } from 'react-native-svg';

import { Colors } from '@/constants/theme';

/**
 * An open envelope with a ticket standing in it: the "check your mail"
 * illustration on sign-in.
 *
 * Plain line art, one stroke weight, no fill but the page colour — the
 * ticket and the pocket are filled with `background` only so that the lines
 * behind them are hidden, the way an opaque object would hide them.
 */
export function EnvelopeTicketIcon({
  size = 72,
  color = Colors.text,
  background = Colors.flatBackground,
}: {
  size?: number;
  color?: string;
  /** Whatever the icon is drawn on, so overlapping parts can occlude. */
  background?: string;
}) {
  const stroke = {
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 72 72">
      {/* The open flap, behind everything. */}
      <Path d="M10 32 L36 12 L62 32" fill="none" {...stroke} />
      {/* The ticket, with its perforation and a stub line. */}
      <Rect x="20" y="18" width="32" height="34" rx="3" fill={background} {...stroke} />
      <Line x1="20" y1="29" x2="52" y2="29" strokeDasharray="2 3" {...stroke} />
      <Line x1="27" y1="37" x2="45" y2="37" {...stroke} />
      {/* The pocket, in front, hiding the ticket's lower half. */}
      <Path d="M10 32 L36 48 L62 32 V60 A2 2 0 0 1 60 62 H12 A2 2 0 0 1 10 60 Z" fill={background} {...stroke} />
    </Svg>
  );
}
