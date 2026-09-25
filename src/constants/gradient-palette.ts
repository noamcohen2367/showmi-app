/**
 * Shared math for `<AnimatedGradientBackground>` (see
 * `src/components/animated-gradient-background.tsx` / `.web.tsx`).
 * Framework-agnostic on purpose (no React/reanimated import) so both the
 * native and web implementations read the exact same, already-vetted numbers
 * instead of each hand-rolling their own.
 *
 * There used to be two sets of alphas here, one per theme, plus a crossfade
 * duration for moving between them. The app has one dark palette now, so
 * there is one set and no crossfade.
 *
 * Every colour the gradient paints is `Colors.primary` alpha-blended over
 * `Colors.background` — never a new hex value. The alphas were chosen, then
 * checked, against WCAG AA (4.5:1) for `textSecondary` — the app's
 * *lowest*-contrast text token — sitting directly on the animation's *peak*
 * with no card or glass backing under it, which is the worst case that can
 * occur.
 *
 * IMPORTANT — these alphas are tuned to the accent's *luminance*, so they do
 * not survive a hue change unedited, and the project has been bitten by that
 * twice. Under `#A56CF2` on `#130F1E`, `textSecondary` falls below 4.5:1 at
 * roughly α 0.41; the peaks below are set under that with room to spare:
 *
 *   top, α 0.34 → rgb( 69, 46,102) → 5.13:1
 *   mid, α 0.16 → rgb( 42, 30, 64) → 6.86:1
 *
 * (`text` and `textSecondary` on the *bottom* stop — solid `background` —
 * trivially pass, since that is the pairing every screen already uses.)
 *
 * To re-derive after changing `primary` or `background` in `theme.ts`:
 * composite `primary` over `background` at each peak alpha, then compute the
 * WCAG 2.1 contrast ratio of `textSecondary` against the result.
 */

/** One leg of the ping-pong ambient loop; a full cycle (0→1→0) is 2× this. */
export const LOOP_LEG_DURATION_MS = 10_000; // → ~20s full cycle, within the 15-25s spec.

export const TOP_ALPHA: readonly [number, number] = [0.24, 0.34];
export const MID_ALPHA: readonly [number, number] = [0.1, 0.16];

/** Gentle drift of where the top→bottom transition sits. */
export const MID_LOCATION_RANGE: readonly [number, number] = [0.45, 0.62];

/**
 * Appends an alpha channel to a `#RRGGBB` hex color, producing `#RRGGBBAA`.
 * Both React Native and the web accept 8-digit hex colors, so this needs no
 * color library — just string math on values already in `theme.ts`.
 *
 * Marked `'worklet'`: this is called from inside `useAnimatedProps`/
 * `useAnimatedStyle` worklets in `animated-gradient-background.tsx`/
 * `.web.tsx`. A plain function imported from another file isn't
 * automatically workletized just because it's *called* from a worklet —
 * without this directive, native (not web) throws at the worklet/JSI
 * boundary the moment the animation first runs, before React ever gets a
 * chance to render an error screen (crashes as: splash shows, app closes,
 * no JS error — exactly what happened on-device before this was added).
 */
export function withAlpha(hexColor: string, alpha: number): string {
  'worklet';
  const channel = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hexColor}${channel}`;
}
