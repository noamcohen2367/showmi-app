/**
 * Every colour, font and spacing step in the app.
 *
 * Nothing outside this file hardcodes a colour. Change the palette here and
 * the whole app re-tints.
 */

import '@/global.css';

import { Platform } from 'react-native';

/* ─────────────────────────────────────────────────────────────────────────
 * ONE THEME, DARK.
 *
 * The app used to carry a light palette and a dark one. It now has a single
 * dark palette, because the design it implements is built on it: the profile
 * header is two coloured spotlights crossing on a near-black ground, and
 * there is no light-mode version of that image — inverted, the lights become
 * stains.
 *
 * The page is a gradient, not a colour, so text is measured against *both*
 * of its ends and the worse one is what counts. The bottom is the lighter,
 * so it decides:
 *
 *                    top #110F1E   bottom #1F1832
 *   text  #F4F0FA        16.82          15.13
 *   textSecondary        8.49            7.64
 *   textMuted            6.52            5.86
 *   primary #A56CF2      5.43            4.88
 *   social  #8FA7EE      8.04            7.23
 *   magenta #C94FD8      5.04            4.53
 *   destructive          8.40            7.55
 *   notice  #FFD166     13.11           11.79
 *   white on primaryButton #7C3FD6       5.93
 *
 * Magenta at 4.53 is the one with no room left. Lightening the gradient's
 * bottom any further puts it under AA.
 *
 * Re-measure all of them if any hex changes.
 * ───────────────────────────────────────────────────────────────────────── */
export const Colors = {
  /**
   * The page, and the top of the gradient laid over it.
   *
   * Also written out in `global.css`, which CSS cannot read from here —
   * change it in both, or web's overscroll is a different dark.
   */
  background: '#110F1E',
  /**
   * The bottom of that gradient. See `gradient-palette.ts`.
   *
   * It matters here and not only there because every surface below has to
   * stay visible against it, and it is the lightest thing the page reaches.
   */
  backgroundDeep: '#1F1832',
  /**
   * The two corner tints in the page gradient — the logo's purple and its
   * blue.
   *
   * These are as bright as they are allowed to get, and the ceiling is set
   * by one token: `primary` is used as text directly on the page in
   * fourteen files, and it is the first thing to fail as the background
   * lightens. At these two corners it measures 4.54 and 4.64 against the
   * 4.5 it needs. One step further in either — `#2A1F4D`, `#152340` — and
   * it drops to 4.30 and 4.48.
   *
   * The first version of this gradient went the other way and kept both
   * corners *below* the base's luminance, on the reasoning that colour need
   * not cost contrast. That was true and it was also invisible: Noam's
   * screenshot showed a page that read as flat black. Correct and useless
   * is still useless.
   *
   * So: lighten either of these and `primary` stops being legible on the
   * page. That is the trade, and it is a real one rather than a caution.
   */
  backgroundTintStart: '#251C44',
  backgroundTintEnd: '#13203C',
  /**
   * Cards, list groups, anything raised off the page.
   *
   * Lifted from `#1E1830` when the gradient's bottom arrived: that value
   * measured 1.01:1 against it — the same colour — so a settings row or a
   * card near the bottom of a screen simply disappeared.
   *
   * This is as light as it can go. One more step and `primary` on it falls
   * under 4.5:1, and `primary` on a raised surface is the selected chip, the
   * link, the active label. So the fill alone is only 1.08:1 against the
   * gradient's bottom, and it is `glassBorder` that actually separates a
   * card from the page there. Surfaces that need to read against the deep
   * end carry one.
   */
  backgroundElement: '#251E3C',
  /** A pressed or selected element, one step further up. */
  backgroundSelected: '#332A57',
  /** Nothing drawn: a root that lets the ambient gradient show through. */
  transparent: 'transparent',

  text: '#F4F0FA',
  textSecondary: '#B3A9C9',
  /** Labels that are present but not active — an unselected tab. */
  textMuted: '#9C93B3',

  /** The brand purple: tints, active states, links into the app's own world. */
  primary: '#A56CF2',
  /** Deeper, for a filled button — `onPrimary` is what reads on it. */
  primaryButton: '#7C3FD6',
  /** What sits on `primaryButton`. Not `background`, which would vanish. */
  onPrimary: '#FFFFFF',
  /** A translucent wash of `primary`, behind a selected pill. */
  primarySoft: 'rgba(165, 108, 242, 0.18)',

  /** The second brand hue. Used for emphasis that is not a UI state. */
  magenta: '#C94FD8',
  /**
   * Everything social: shared shows, follower counts, the figure icon's
   * accents. Kept distinct from `primary` so "this involves other people"
   * never reads as "this is selected".
   */
  social: '#8FA7EE',

  /** Sign out, delete, report. */
  destructive: '#FF8A96',

  /**
   * The notification bell, and nothing else yet.
   *
   * A warm gold rather than another brand hue, because the bell is the one
   * control on the top bar that will eventually carry *news* — and news has
   * to be distinguishable at a glance from the purple that means "selected"
   * everywhere else in the app.
   *
   * 13.06:1 against the background and 7.69:1 against a lit glass button,
   * so it clears the 3:1 an icon needs with room to spare at either end of
   * what the material can resolve to.
   */
  notice: '#FFD166',

  /* ───────────────────────────────────────────────────────────────────────
   * GLASS — a translucent panel over the page.
   *
   * The border is what makes it read as a surface rather than as a lighter
   * patch of background; at 5% fill alone the edge disappears entirely.
   * ─────────────────────────────────────────────────────────────────────── */
  glass: 'rgba(255, 255, 255, 0.05)',
  glassBorder: 'rgba(255, 255, 255, 0.08)',

  /* ───────────────────────────────────────────────────────────────────────
   * ON-PHOTO — text and scrim that sit on an image rather than on the app's
   * own background.
   *
   * Legibility here is decided by the photo's pixels, which no palette
   * controls, so it commits to white over a dark scrim whatever the artwork
   * turns out to be. Measured worst case — white over the scrim at its
   * strongest, composited on a pure *white* photo, the least favourable
   * image that can load — is 16.48:1 at alpha 0.88 and 9.29:1 at 0.72.
   * Weakening the bottom stop below ~0.55 (4.74:1) puts that at risk.
   * ─────────────────────────────────────────────────────────────────────── */
  onImage: '#FFFFFF',
  scrim: '#000000',

  /**
   * Hyperlink text — out of the app, to somewhere else.
   *
   * Deliberately not `primary`: a link the same colour as every selected
   * state stops reading as a link. This replaced a blue that measured
   * 3.50:1 and had been carried as a known AA failure.
   */
  link: '#8FA7EE',

  /* ───────────────────────────────────────────────────────────────────────
   * FLAT — the matte set used by sign-in, first-profile, and the signed-out
   * profile.
   *
   * Solid fills and 1px hairlines only: no glass, no glow, no gradient. The
   * screens that use it paint `flatBackground` over the page gradient.
   *
   * Measured against `flatBackground` #181424 unless noted:
   *   text #F4F0FA          16.76
   *   flatTextSecondary      8.81
   *   flatTextHint           5.28  (4.59 on flatSurface, where placeholders sit)
   *   primary                5.18  (field errors)
   *   onCta on cta           4.59  (spec asked #7C5CFF, where white is 4.35 —
   *                                 under AA for 16px text. #7859F7 is the
   *                                 same hue 3% darker and the first to clear)
   *   tabActive on tabActiveSurface   4.72
   *   success vs flatSurface 7.46  (an icon needs 3:1)
   * ─────────────────────────────────────────────────────────────────────── */
  flatBackground: '#181424',
  /** Inputs, unselected chips, the avatar circle, icon buttons. */
  flatSurface: '#252036',
  /** The 1px edge on every flat surface. */
  flatHairline: '#3B3354',
  flatTextSecondary: '#B8B2CA',
  /** Hints, placeholders, inactive tabs. */
  flatTextHint: '#8E87A3',
  /** Unselected chip labels and line-art icons. */
  flatTextSoft: '#D5D0E2',
  /** The primary call to action and the selected chip: one violet. */
  cta: '#7859F7',
  onCta: '#FFFFFF',
  /** The bottom tab bar's own surface, a step under `flatSurface`. */
  tabBar: '#201B30',
  /** Behind the selected tab (Android indicator, web). */
  tabActiveSurface: '#352D4D',
  /** The selected tab's icon and label. */
  tabActive: '#A78BFA',
  /** A username that is well-formed and not visibly taken. */
  success: '#2ECC71',
  onSuccess: '#FFFFFF',
} as const;

export type ThemeColor = keyof typeof Colors;

/* ─────────────────────────────────────────────────────────────────────────
 * CATEGORY TINTS — the gradients behind the Search screen's category cards.
 *
 * The one place the app uses colours that are NOT the brand, and a
 * deliberate exception: their job is to make six cards tellable apart at a
 * glance, and six shades of one accent would read as six copies of the same
 * card. They are identity colours for content, never UI state — nothing
 * selected, active or interactive is ever tinted with one.
 *
 * No purple in the set, for a sharper reason now that the brand is purple: a
 * purple card would read as the selected one.
 *
 * Every pair is dark enough for white label text. Check any new pair the
 * same way before shipping it.
 * ───────────────────────────────────────────────────────────────────────── */
export const CategoryTints: readonly (readonly [string, string])[] = [
  ['#9A3412', '#C2410C'], // terracotta
  ['#115E59', '#0F766E'], // teal
  ['#1E3A8A', '#1D4ED8'], // deep blue
  ['#9F1239', '#BE123C'], // crimson
  ['#854D0E', '#A16207'], // amber
  ['#3F6212', '#4D7C0F'], // olive
] as const;

/* ─────────────────────────────────────────────────────────────────────────
 * The tint laid over a category card's photograph.
 *
 * The card shows a real production photo with its category's colour over
 * it, and the label sits at the bottom. Legibility therefore depends on a
 * photo nobody controls, so the tint has to carry it alone — measured
 * against the least favourable image that can load, a pure white one.
 *
 * A ramp rather than a flat wash: the top stays light enough to read as a
 * photograph, and the strength is spent at the bottom where the text is.
 * Measured for white text over each tint composited on white, at the three
 * places a label actually lands on a 1.7-ratio card:
 *
 *                 2-line top (α .82)   bottom line (α .87)
 *   terracotta          4.98                 5.52
 *   teal                4.90                 5.51
 *   deep blue           6.31                 7.17
 *   crimson             5.76                 6.30
 *   amber               4.53                 5.03
 *   olive               4.61                 5.11
 *   #55279D (all)       6.17                 6.90
 *
 * Weakening the bottom stop below about 0.80 puts amber under AA. Re-measure
 * the whole table if a tint changes — and note the brand magenta was tried
 * here and rejected: it never reaches 4.5:1 at any alpha, topping out at
 * 3.30 even fully opaque.
 * ───────────────────────────────────────────────────────────────────────── */
export const CategoryPhotoLocations = [0, 0.55, 1] as const;
export const CategoryPhotoAlphas = [0.55, 0.72, 0.92] as const;

/**
 * The tint for the "all shows" card.
 *
 * Purple, so it still reads as the app's own tile rather than a seventh
 * genre — but a full step darker than `primaryButton`, which measured 4.20
 * against a two-line label and was the one candidate that failed.
 */
export const AllShowsTint = '#55279D';

/**
 * Picks a tint for a category name, stably.
 *
 * Hashed from the name rather than taken by array index, so a category keeps
 * its colour when the API returns the list in a different order or adds one
 * in the middle — otherwise every card on screen would change colour
 * whenever the catalogue did.
 */
export function categoryTint(name: string): readonly [string, string] {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return CategoryTints[hash % CategoryTints.length];
}

/* ─────────────────────────────────────────────────────────────────────────
 * POSTER TINTS — what a show with no artwork gets instead.
 *
 * Unlike `CategoryTints` above, these stay inside the brand's own family.
 * They are not identity colours and are not meant to be told apart; their
 * only job is that a wall of postless shows does not read as a wall of
 * identical grey rectangles. Six near-neighbours do that; six unrelated hues
 * would make the missing artwork the loudest thing in the grid.
 *
 * Every pair is dark enough for the white title laid over it — the weakest
 * is the steel blue's light stop at 7.96:1.
 * ───────────────────────────────────────────────────────────────────────── */
export const PosterTints: readonly (readonly [string, string])[] = [
  ['#3B2560', '#5B3A8C'], // deep violet
  ['#2A2450', '#453C7A'], // indigo
  ['#4A2350', '#6E3573'], // plum
  ['#232B52', '#3A4A85'], // navy
  ['#3E2145', '#5E3468'], // aubergine
  ['#1F3350', '#31527E'], // steel blue
] as const;

/**
 * Picks a poster tint for a show, stably.
 *
 * Hashed from the show's id rather than its position in any list, so the
 * same show is the same colour on the home feed, in the watchlist and on
 * somebody's profile — and stays that colour when the catalogue reorders.
 */
export function posterTint(id: string): readonly [string, string] {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return PosterTints[hash % PosterTints.length];
}

/* ─────────────────────────────────────────────────────────────────────────
 * TYPOGRAPHY
 *
 * One family, Rubik, loaded in the root layout in three weights. It carries
 * everything, headings and big numbers included: titles are `bodyBold`.
 * There used to be a second, display face (Secular One) for headings and
 * stat numbers; Noam moved all of it to Rubik so the screens read as one
 * typeface, and the token was removed so it cannot creep back. Rubik is
 * Hebrew-first — the platform's own font is not, and the difference shows
 * the moment a heading sits beside a Hebrew word.
 *
 * The string names are the ones `expo-font` registers; they only exist once
 * the fonts have loaded, which is why the splash is held until they do.
 * ───────────────────────────────────────────────────────────────────────── */
export const Fonts = {
  body: 'Rubik_400Regular',
  bodyMedium: 'Rubik_500Medium',
  bodyBold: 'Rubik_700Bold',
  mono: Platform.select({ ios: 'ui-monospace', default: 'monospace' }),
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/**
 * Corner radii, named for what they go on rather than by size, so a card and
 * a button cannot drift apart by someone picking the nearest number.
 */
export const Radius = {
  /** Big containers — the stats card, a spotlight header. */
  container: 22,
  /** Buttons and posters. */
  control: 14,
  /** A group of list rows. */
  group: 18,
  /** Chips and anything else fully rounded. */
  pill: 999,
} as const;

/**
 * Height the native tab bar occupies, excluding the home indicator below it.
 *
 * The indicator is device-dependent and this constant is not, so anything
 * positioned against the bar has to add `useSafeAreaInsets().bottom` as
 * well — see `useTabBarClearance` in the watchlist screen for what happens
 * when it does not.
 */
export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;

/** Widest the content ever gets, so a tablet does not stretch one column. */
export const MaxContentWidth = 800;

/** Below this, the web nav collapses from a sidebar to a bottom bar. */
export const WebNavBreakpoint = 768;

export const WebBottomTabBarHeight = Platform.OS === 'web' ? 58 : 64;

/**
 * The large screen title. Smaller on the web: in a phone browser the
 * toolbar takes part of the height, and the app's sizes read as oversized
 * there (Noam, December 2026). Native keeps 34.
 */
export const ScreenTitleSize = Platform.OS === 'web' ? 28 : 34;

export const WebSidebarWidth = 240;
