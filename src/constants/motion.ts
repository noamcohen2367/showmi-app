import { Easing } from 'react-native-reanimated';

/**
 * Shared motion tokens.
 *
 * These exist because the values were drifting. `ENTRY_MS = 180` lives in
 * `search.tsx`, `ENTER_MS = 180` in `favorites.tsx`, `DOWN_MS`/`UP_MS` in
 * `pressable-scale.tsx` — the same numbers under four names, with nothing
 * saying they are meant to agree. A fifth copy was the alternative to this
 * file.
 *
 * Only what is actually used lives here. A token nobody imports is a
 * decision nobody made.
 */

/**
 * Curves.
 *
 * `out` is a strong ease-out, and it is the default for anything entering or
 * leaving. Reanimated's own built-ins are as weak as CSS's, and the builders'
 * default (`Easing.inOut(Easing.quad)`) has an ease-in half — which delays
 * the exact moment the user is looking at. There is no `in` token on purpose:
 * ease-in has no use on UI.
 */
export const Ease = {
  out: Easing.bezier(0.23, 1, 0.32, 1),
} as const;

/**
 * Durations, in milliseconds.
 *
 * `entry` is the 180ms the search and watchlist screens already fade at, so
 * content arriving on the home screen matches content arriving there. Well
 * inside the 300ms ceiling a UI animation has before it stops reading as a
 * response and starts reading as a wait.
 */
export const Duration = {
  entry: 180,
} as const;
