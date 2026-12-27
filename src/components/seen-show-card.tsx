import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { Pressable } from './pressable';

import { GlassView } from 'expo-glass-effect';

import { PressableScale } from './pressable-scale';
import { ShowPoster } from './show-poster';
import { StarRating } from './star-rating';
import { ThemedText } from './themed-text';

import { withAlpha } from '@/constants/gradient-palette';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { CustomWatchlistItem } from '@/hooks/use-watchlist';
import type { Show } from '@/types/show';
import { isolate } from '@/utils/date';

/**
 * The scrim behind the title.
 *
 * Four stops rather than a simple fade, and the extra two are load-bearing.
 * A plain ramp reaches full strength only at the very bottom edge, which is
 * below the text — so the *top* line of a two-line title lands where the
 * scrim is still weak. Measured against the least favourable poster that can
 * load, a pure white one, a plain 0→0.8 ramp leaves that line at **2.58:1**.
 * Unreadable, and invisible in testing unless a long title happens to meet a
 * bright poster.
 *
 * These stops saturate by 74% of the card's height — just above where a
 * second line begins — so the whole text block sits on scrim that is already
 * near full strength:
 *
 *   top line    α 0.688 →  8.06:1
 *   bottom line α 0.770 → 11.20:1
 *
 * Above 55% the scrim is ≤0.08, so the poster itself stays essentially
 * untouched; the darkening is spent only where it buys legibility.
 */
const SCRIM_LOCATIONS = [0, 0.55, 0.74, 1] as const;
const SCRIM_ALPHAS = [0, 0.08, 0.68, 0.8] as const;

/** Soft separation for the glyphs themselves, on top of the scrim. */
const TEXT_SHADOW_ALPHA = 0.4;

/** Posters are portrait; 2:3 is the shape the theatres actually publish. */
const CARD_ASPECT = 2 / 3;

const CARD_RADIUS = 24;
const BADGE_SIZE = 32;

/**
 * The one line under a hand-typed show's name: where, and when.
 *
 * Whichever of the two the user actually filled in — both fields are
 * optional, and a card with neither simply has no second line rather than a
 * placeholder apologising for it.
 *
 * A `year` date prints as the bare year. Rendering "1 בינואר 2019" for
 * someone who typed "2019" would be inventing a day they never claimed, and
 * it is exactly the reason the precision is stored alongside the date.
 */
function describeCustomEntry(item: CustomWatchlistItem): string | undefined {
  const when = item.seenOn
    ? item.seenOn.precision === 'year'
      ? item.seenOn.date.slice(0, 4)
      : new Date(`${item.seenOn.date}T00:00:00`).toLocaleDateString('he-IL', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })
    : undefined;

  // Each half is isolated: a venue is often Latin ("Victoria Palace"), a
  // year is digits, and the line they form is Hebrew. Joined bare, the two
  // sides decide each other's layout — see `isolate`.
  return (
    [item.location, when]
      .filter(Boolean)
      .map((part) => isolate(part as string))
      .join(' · ') || undefined
  );
}

/**
 * A card in the "already seen" grid.
 *
 * Deliberately carries no date. Everywhere else in the app a show's next
 * showtime is the most useful thing about it; here it is the one piece of
 * information that cannot matter, because the user is looking at a record of
 * something they have already been to.
 *
 * The name sits inside the artwork rather than under it so the grid reads as
 * a wall of posters — closer to a shelf of things collected than to a list of
 * things pending, which is the difference between this list and the other one.
 *
 * Nothing here is dimmed for having been seen. A greyed card would say "this
 * one no longer counts", and the opposite is true: this list is the part of
 * the app a user has actually earned.
 */
function SeenCardFrame({
  children,
  title,
  subtitle,
  onPress,
  onUnsee,
  accessibilityLabel,
  badgeLabel,
  rating,
  note,
  style,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  /** Present only where "no longer seen" is a meaningful thing to say. */
  onUnsee?: () => void;
  accessibilityLabel: string;
  badgeLabel?: string;
  /** The user's own rating, if they left one. */
  rating?: number;
  /** The user's own review text, if they wrote any. */
  note?: string;
  style?: ViewStyle;
}) {
  const theme = useTheme();

  const onArtwork = {
    color: theme.onImage,
    textShadowColor: withAlpha(theme.scrim, TEXT_SHADOW_ALPHA),
  };

  /* Glass rather than a filled chip with a white ring around it.
     
     The ring existed to keep the chip's own edge from dissolving into a dark
     poster, and a solid fill kept the tick legible on a bright one. Glass
     does both jobs at once — it darkens over a light poster and lightens
     over a dark one, because it samples what is behind it — so the outline
     it was compensating for is no longer needed.

     The tick is white with a shadow rather than tinted: glass has no fixed
     colour of its own, so the glyph cannot rely on a contrast pair the way
     it could against `primaryButton`.

     It is also the control for undoing "seen", which is why it is a chip and
     not decoration. The tick already means "seen", so pressing it to stop
     meaning that is the shortest thing to explain — shorter than a long
     press, which would be invisible, and than a swipe, which in a grid has
     no obvious direction. */
  const badge = (
    <GlassView style={styles.badge} glassEffectStyle="regular" isInteractive={!!onUnsee}>
      <Ionicons
        name="checkmark"
        size={18}
        color={theme.onImage}
        style={styles.badgeGlyph}
      />
    </GlassView>
  );

  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={accessibilityLabel}
      style={[styles.card, style]}>
      {children}

      <LinearGradient
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        colors={[
          withAlpha(theme.scrim, SCRIM_ALPHAS[0]),
          withAlpha(theme.scrim, SCRIM_ALPHAS[1]),
          withAlpha(theme.scrim, SCRIM_ALPHAS[2]),
          withAlpha(theme.scrim, SCRIM_ALPHAS[3]),
        ]}
        locations={SCRIM_LOCATIONS}
      />

      {/* Pinned to the bottom rather than laid out in flow, so a one-line and
          a two-line title share the same baseline across a row of cards. */}
      <View style={styles.text} pointerEvents="none">
        {/* What you said about it, in your own words, sitting above the name
            like something the card is telling you. Two lines at most: this is
            a reminder of a review, not the review — the show's own page is
            where it is read. */}
        {note ? (
          <View style={styles.bubble}>
            <ThemedText type="small" numberOfLines={2} style={styles.bubbleText}>
              {note}
            </ThemedText>
            {/* The tail. A rotated square with two of its corners rounded
                away, so it reads as part of the bubble rather than as a
                triangle stuck underneath it. */}
            <View style={styles.bubbleTail} />
          </View>
        ) : null}

        {rating !== undefined ? (
          <View style={styles.stars}>
            <StarRating value={rating} size={13} />
          </View>
        ) : null}

        <ThemedText style={[styles.title, onArtwork]} numberOfLines={2}>
          {title}
        </ThemedText>
        {subtitle ? (
          <ThemedText style={[styles.subtitle, onArtwork]} numberOfLines={1}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>

      {onUnsee ? (
        <Pressable
          onPress={onUnsee}
          accessibilityRole="button"
          accessibilityLabel={badgeLabel}
          // The chip sits inside another pressable; without a slop of its own
          // the card swallows presses meant for it.
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.badgeHit, pressed && styles.pressed]}>
          {badge}
        </Pressable>
      ) : (
        <View style={styles.badgeHit}>{badge}</View>
      )}
    </PressableScale>
  );
}

export function SeenShowCard({
  show,
  onUnsee,
  mark,
}: {
  show: Show;
  /** Absent on somebody else's profile, where the tick is a label, not a control. */
  onUnsee?: () => void;
  /**
   * The signed-in user's own review of this show, if they wrote one.
   *
   * Passed in rather than fetched here: this card appears in a grid, and a
   * request per card is a request per scroll. The screen above it holds one
   * map for all of them — see `useOwnReviews`.
   */
  mark?: { rating: number; body: string | null };
}) {
  const router = useRouter();

  return (
    <SeenCardFrame
      title={show.name}
      onPress={() => router.push({ pathname: '/show/[id]', params: { id: show.id } })}
      onUnsee={onUnsee}
      badgeLabel={onUnsee ? `החזרת ${show.name} לרוצה לראות` : undefined}
      rating={mark?.rating}
      note={mark?.body ?? undefined}
      accessibilityLabel={
        mark
          ? `${show.name}, נצפתה, דירגת ${mark.rating} מתוך 5`
          : `${show.name}, נצפתה`
      }>
      {/* No fallback label: the name is overlaid below, and the scrim would
          otherwise sit on a second copy of it. */}
      <ShowPoster show={show} style={styles.poster} showFallbackLabel={false} />
    </SeenCardFrame>
  );
}

/**
 * A hand-typed entry, in the same grid.
 *
 * There is no `Show` behind it — no poster, no venue, nowhere to navigate —
 * so a glyph stands in for the artwork rather than a broken image. Everything
 * else is identical to a catalogue card, deliberately: the two kinds sit in
 * one grid, and a row of cards that were shaped differently would read as a
 * rendering fault rather than as a distinction.
 *
 * Its tick is NOT a control, unlike the catalogue card's. "No longer seen"
 * makes no sense for an entry that exists only because somebody saw it — and
 * the want-to-see list renders catalogue shows only, so moving one there
 * would make it vanish from the app entirely.
 */
export function SeenCustomCard({
  item,
  onRemove,
}: {
  item: CustomWatchlistItem;
  /** Absent on somebody else's profile, where nothing here is yours to delete. */
  onRemove?: () => void;
}) {
  const theme = useTheme();

  return (
    <SeenCardFrame
      title={item.name}
      subtitle={describeCustomEntry(item)}
      accessibilityLabel={`${item.name}, נוסף ידנית`}
      style={{ backgroundColor: theme.backgroundElement }}>
      <View style={styles.placeholder}>
        <Ionicons name="ticket-outline" size={36} color={theme.textSecondary} />
      </View>

      {onRemove ? (
        <Pressable
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`הסרת ${item.name}`}
          hitSlop={Spacing.two}
          style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
          <Ionicons name="close" size={18} color={theme.onImage} />
        </Pressable>
      ) : null}
    </SeenCardFrame>
  );
}

const styles = StyleSheet.create({
  card: {
    // Fills its cell; the grid's column width lives on the wrapper in
    // `favorites.tsx`, which is also what the layout animation animates.
    width: '100%',
    aspectRatio: CARD_ASPECT,
    borderRadius: CARD_RADIUS,
    // Clips poster, scrim and text to the same rounded corners.
    overflow: 'hidden',
  },
  poster: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  placeholder: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeHit: {
    position: 'absolute',
    top: Spacing.three - Spacing.one,
    // Logical, so the chip sits on the card's trailing edge under RTL rather
    // than being pinned to one physical side — the opposite corner from the
    // right-aligned title below.
    insetInlineEnd: Spacing.three - Spacing.one,
  },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    // Clipped, or the glass fills its bounding box and the circle is square.
    overflow: 'hidden',
  },
  badgeGlyph: {
    // Glass takes the colour of whatever is behind it, so a white tick has
    // no guaranteed contrast pair. The shadow is what carries it over a
    // pale poster.
    textShadowColor: 'rgba(0, 0, 0, 0.55)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  remove: {
    position: 'absolute',
    top: Spacing.three - Spacing.one,
    insetInlineStart: Spacing.three - Spacing.one,
  },
  text: {
    position: 'absolute',
    bottom: Spacing.three,
    insetInlineStart: Spacing.three,
    insetInlineEnd: Spacing.three,
    gap: 2,
  },
  bubble: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    backgroundColor: Colors.onImage,
    borderRadius: Radius.control,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    marginBottom: Spacing.two,
  },
  bubbleText: {
    // Near-black on the bubble's white, not the theme's light text — the
    // bubble is the one surface in this card that is not dark.
    color: Colors.background,
    textAlign: 'auto',
    writingDirection: 'rtl',
  },
  bubbleTail: {
    position: 'absolute',
    bottom: -4,
    // Under the leading edge, which is the right under RTL, so the tail
    // points down at the title it belongs to rather than off the card.
    insetInlineStart: Spacing.three,
    width: 10,
    height: 10,
    backgroundColor: Colors.onImage,
    transform: [{ rotate: '45deg' }],
    borderBottomRightRadius: 2,
  },
  stars: {
    alignSelf: 'flex-start',
    marginBottom: 2,
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    // Naming the bold face rather than setting `fontWeight`: Rubik is
    // loaded as three separate families, and a weight on top of a custom
    // family is either ignored or faked. See `themed-text.tsx`.
    fontFamily: Fonts.bodyBold,
    textAlign: 'auto',
    // Keeps a title that mixes Hebrew with a Latin word or a digit from
    // reordering itself; `textAlign` alone only moves the block.
    writingDirection: 'rtl',
    // Geometry only — the colour is read from the theme at render time.
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Fonts.bodyMedium,
    textAlign: 'auto',
    writingDirection: 'rtl',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  pressed: {
    opacity: 0.85,
  },
});
