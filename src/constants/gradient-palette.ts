/**
 * The background gradient behind every screen.
 *
 * Two fixed colours, `Colors.background` at the top and `Colors.backgroundDeep`
 * at the bottom. That is all it is now.
 *
 * It used to be `Colors.primary` composited over the background at a pair of
 * alphas that drifted on a twenty-second loop, with the peaks chosen by
 * measuring `textSecondary` against them — a whole apparatus that existed
 * because the colour was derived rather than chosen. Noam chose the two
 * colours, so there is nothing left to derive, and the contrast table moved
 * to `theme.ts` where the two ends are now ordinary palette values that
 * every other token is measured against.
 *
 * `withAlpha` stays: the scrims on the poster cards still use it.
 */

/**
 * Appends an alpha channel to a `#RRGGBB` hex color, producing `#RRGGBBAA`.
 * Both React Native and the web accept 8-digit hex colors, so this needs no
 * color library — just string math on values already in `theme.ts`.
 *
 * Marked `'worklet'`: it is called from inside reanimated worklets. A plain
 * function imported from another file isn't automatically workletized just
 * because it's *called* from one — without this directive, native (not web)
 * throws at the worklet/JSI boundary the moment the animation first runs,
 * before React ever gets a chance to render an error screen (it crashes as:
 * splash shows, app closes, no JS error — exactly what happened on-device
 * before this was added).
 */
export function withAlpha(hexColor: string, alpha: number): string {
  'worklet';
  const channel = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hexColor}${channel}`;
}
