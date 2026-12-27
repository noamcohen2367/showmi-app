import Ionicons from '@expo/vector-icons/Ionicons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { NativeButton } from '@/components/native-button';
import { ReviewSection } from '@/components/review-section';
import { SaveButton } from '@/components/save-button';
import { Pressable } from '@/components/pressable';
import { ShowPoster } from '@/components/show-poster';
import { ShowtimePickerSheet } from '@/components/showtime-picker-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { withAlpha } from '@/constants/gradient-palette';
import { Colors, MaxContentWidth, Radius, Spacing, WebNavBreakpoint } from '@/constants/theme';
import { useHomeFeed } from '@/hooks/use-home-feed';
import { useShowRating } from '@/hooks/use-show-rating';
import { HorizontalShowSection } from '@/components/horizontal-show-section';
import { similarShows } from '@/utils/similar-shows';
import { todayKey } from '@/utils/date-filter';
import { useTheme } from '@/hooks/use-theme';
import type { Show } from '@/types/show';
import { formatShowtime, formatShowtimeCompact, nextUpcomingShowtime } from '@/utils/date';

/** How hard the background poster is blurred, in points. Tune by eye. */
const POSTER_BLUR_RADIUS = 60;

/** The booking button's height, so the bar it sits in keeps one height. */
const CTA_HEIGHT = 54;

/** Two points over SwiftUI's default of 17. A quarter larger was tried and
 *  read as shouting; this is enough to make it the one action on the page. */
const CTA_FONT_SIZE = 16;

/**
 * How much room the scrolled content leaves for the floating bar.
 *
 * The bar's own height plus the gap under it and a little air, so the last
 * thing on the page clears the button rather than stopping exactly at it.
 */
const BAR_CLEARANCE = CTA_HEIGHT + Spacing.three * 2 + Spacing.five;

/**
 * Roughly where the hero's bottom edge falls, as a fraction of screen
 * height. The hero is `min(width, MaxContentWidth) * 0.9` tall, which works
 * out to ~42% of a phone screen (51% on an SE).
 */
const HERO_FRACTION = 0.42;

/**
 * The background gradient: barely there at the top, half-strength where the
 * hero ends, solid by the bottom of the block.
 *
 * The middle stop is pinned to `HERO_FRACTION` because that is the exact
 * point the poster stops being hidden and starts being seen. An earlier
 * version ramped to full strength by 40% — *above* the hero's bottom edge —
 * which meant the entire fade happened behind an opaque image and the blur
 * was never visible at all, on any device. That is the bug this replaces.
 *
 * Starting at 0.12 rather than 0 is free: that band sits behind the hero and
 * is never seen. It is what lifts dark mode's info row — the first text
 * below the hero, and the tightest case — from 3.49:1 to 4.64:1.
 *
 * Measured worst case (a near-black poster under light theme, a near-white
 * one under dark), for `theme.text` at the four places body copy sits:
 *
 *            info row   synopsis   detail rows   last row
 *   light      6.12       8.43        12.04       17.22
 *   dark       4.64       6.79        11.20       18.01
 *
 * `textSecondary` does NOT clear 4.5:1 against these — see `DetailRow` and
 * the info row for why body copy on this screen uses `theme.text` instead.
 */
const SCRIM_LOCATIONS = [0, HERO_FRACTION, 1] as const;
const SCRIM_ALPHAS = [0.12, 0.5, 0.98] as const;

/**
 * Show detail (`/show/[id]`).
 *
 * Lives outside the `(tabs)` group deliberately, so it pushes over the tab
 * bar as a full screen rather than inside a tab — a show reached from Home,
 * Search or the watchlist is the same screen either way, and shouldn't
 * appear to belong to whichever tab you came from.
 *
 * The show is read out of the same `useHomeFeed` every other screen uses
 * rather than a per-screen `fetchShowById`, so navigating here never
 * triggers a second load of data the app already has.
 */
export default function ShowDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const result = useHomeFeed();

  const show = useMemo(() => {
    if (result.status !== 'ready') return undefined;
    return result.feed.all.find((candidate) => candidate.id === id);
  }, [result, id]);

  if (result.status === 'loading') {
    return (
      <CenteredState>
        <ActivityIndicator />
      </CenteredState>
    );
  }

  if (result.status === 'error' || !show) {
    return (
      <CenteredState>
        <ThemedText themeColor="textSecondary">
          {result.status === 'error'
            ? 'אירעה שגיאה בטעינת ההצגה.'
            : 'ההצגה לא נמצאה.'}
        </ThemedText>
      </CenteredState>
    );
  }

  return <ShowDetail show={show} />;
}

function ShowDetail({ show }: { show: Show }) {
  // Read here rather than passed down: the feed is cached and shared, so
  // asking for it again costs nothing, and threading a list through a prop
  // only so this row can exist would put it in the screen's signature.
  const feed = useHomeFeed();
  const rating = useShowRating(show.id);

  // What is like *this show* — not what this user would like, which is a
  // different question answered elsewhere. See `similarShows`.
  const similar = useMemo(
    () =>
      feed.status === 'ready'
        ? similarShows({ show, all: feed.feed.all, nowKey: todayKey() })
        : [],
    [show, feed],
  );

  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const next = nextUpcomingShowtime(show.showtimes);
  // Web only: the bar's real height, so the content always clears it. The
  // fixed `BAR_CLEARANCE` assumes a one-line date, and on a narrow phone the
  // bar grew past it and sat on the last row of the page.
  const [barHeight, setBarHeight] = useState(0);
  const isWeb = Platform.OS === 'web';
  // Under 400px the long date wrapped onto three lines beside the button.
  // Under 380 the date and the button do not fit side by side even with the
  // short date and a smaller button, so they stack: the date on its own line
  // (with room for the long form again), the button full-width below it.
  // Between 380 and 400 they stay side by side with the short date.
  const stackedBar = isWeb && windowWidth < 380;
  const compactDate = isWeb && windowWidth < 400 && !stackedBar;
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        // The bar floats over this rather than sitting under it, so the
        // content has to reserve the room itself — otherwise the last
        // review is permanently behind the button.
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom:
              insets.bottom +
              (isWeb ? Math.max(BAR_CLEARANCE, barHeight + Spacing.three + Spacing.five) : BAR_CLEARANCE),
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Inside the ScrollView, not pinned to the screen, so it scrolls away
            with the content. That is what makes the long fade safe: every
            paragraph sits at a fixed point on the gradient instead of sliding
            through it, so its contrast is a constant rather than a function of
            scroll position. First child, so everything after it paints on top. */}
        <PosterBackground show={show} />

        <Hero show={show} onBack={() => router.back()} />

        <View style={styles.body}>
          <View style={styles.infoRow}>
            {/* The title sits immediately beside it, so the fallback stays
                blank rather than printing the name twice. */}
            <ShowPoster
              show={show}
              style={styles.thumbnail}
              showFallbackLabel={false}
            />
            <View style={styles.infoText}>
              <ThemedText type="title" style={styles.name} numberOfLines={2}>
                {show.name}
              </ThemedText>
              {/* `theme.text`, not `textSecondary`, and that is a legibility
                  requirement rather than a style preference — see
                  `SCRIM_ALPHAS`. This line is the first text below the hero,
                  where the gradient is weakest and the blurred poster shows
                  through most; `textSecondary` measures 1.30:1 there. The
                  smaller size still separates it from the name above. */}
              {/* The icon leads the line, which under RTL puts it on the
                  right of the text. */}
              <View style={styles.venueLine}>
                <Ionicons name="location-outline" size={14} color={theme.text} />
                <ThemedText type="small" style={styles.venueText}>
                  {show.theater.name}, {show.theater.city}
                </ThemedText>
              </View>
              {next ? (
                <ThemedText type="small" themeColor="primary">
                  {formatShowtime(next.startsAt)}
                </ThemedText>
              ) : null}

              {/* Only once somebody has actually rated it. An average of
                  nothing is not zero stars, it is no answer — and a row of
                  empty stars would read as the second. */}
              {rating && rating.average !== null ? (
                <View style={styles.ratingLine}>
                  <Ionicons name="star" size={13} color={theme.primary} />
                  <ThemedText type="smallBold" themeColor="primary">
                    {rating.average.toFixed(1)}
                  </ThemedText>
                  <ThemedText type="small">
                    {rating.count === 1 ? 'ביקורת אחת' : `${rating.count} ביקורות`}
                  </ThemedText>
                </View>
              ) : null}
            </View>
          </View>

          {/* Same reason as the venue line above: this sits over the visible
              part of the blurred poster, where `textSecondary` doesn't clear
              AA. Hierarchy comes from the line height and the section titles
              around it instead of from a dimmer colour. */}
          <ThemedText style={styles.synopsis}>{show.synopsis}</ThemedText>

          <ThemedText type="subtitle" style={styles.sectionTitle}>
            פרטים
          </ThemedText>

          {/* Absent rather than empty. The scraper's genre mapping is
              deliberately conservative, so a good share of the catalogue
              carries no category at all, and a row with a tag icon and
              nothing beside it reads as a failure to load. */}
          {show.categories.length > 0 ? (
            <DetailRow icon="pricetags-outline">
              <View style={styles.tags}>
                {show.categories.map((category, index) => (
                  <Pressable
                    key={category}
                    accessibilityRole="link"
                    accessibilityLabel={`הצגות בקטגוריה ${category}`}
                    // Sends the category through to Search rather than filtering
                    // in place: a tag on a detail screen means "show me more like
                    // this", which is a search, not a change to this screen.
                    onPress={() =>
                      router.push({ pathname: '/search', params: { category } })
                    }
                  >
                    <ThemedText
                      type="small"
                      themeColor="primary"
                      style={styles.tag}
                    >
                      {category}
                      {index < show.categories.length - 1 ? ',' : ''}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
            </DetailRow>
          ) : null}

          {show.actors.length > 0 ? (
            <DetailRow icon="people-outline">
              <ThemedText type="small">
                {show.actors.map((actor) => actor.name).join(', ')}
              </ThemedText>
            </DetailRow>
          ) : null}

          <DetailRow icon="calendar-outline">
            {show.showtimes.length > 0 ? (
              // Opens the same date picker as the booking bar: "N dates"
              // is exactly where someone looks for the other dates.
              <Pressable
                onPress={() => setPickerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`${show.showtimes.length} מועדים קרובים, פתיחת בחירת מועד`}
                hitSlop={Spacing.two}>
                <ThemedText type="small" themeColor="primary">
                  {`${show.showtimes.length} מועדים קרובים`}
                </ThemedText>
              </Pressable>
            ) : (
              <ThemedText type="small">אין מועדים זמינים כרגע</ThemedText>
            )}
          </DetailRow>

          {/* Last, below the facts. Somebody arriving at a show wants to know
              what it is and when it plays before they want other people's
              opinions of it. */}
          <ReviewSection showId={show.id} showName={show.name} />
        </View>

        {/* Outside `body`, which is padded and width-capped — a carousel
            has to reach both edges or its cards look inset from a page they
            are meant to scroll past. Renders nothing when nothing matches,
            rather than a heading over an empty row. */}
        {similar.length > 0 ? (
          <View style={styles.similar}>
            <HorizontalShowSection title="הצגות דומות" shows={similar} pinToStart />
          </View>
        ) : null}
      </ScrollView>

      {/* Floats above the content rather than spanning the screen's foot.

          It used to be a full-width band with a hairline along its top,
          which is a wall: the poster stopped at it. Inset from all three
          edges and rounded, it reads as a control resting over the page,
          and the artwork carries on underneath and around it.

          The `backgroundColor` is not redundant with the glass. `GlassView`
          degrades to a plain `View` on Android and web, and without a fill
          the label would sit on whatever happened to scroll behind it. */}
      <GlassView
        glassEffectStyle="regular"
        colorScheme="dark"
        onLayout={isWeb ? (event) => setBarHeight(event.nativeEvent.layout.height) : undefined}
        style={[
          styles.bottomBar,
          {
            bottom: insets.bottom + Spacing.three,
            backgroundColor: isLiquidGlassAvailable()
              ? undefined
              : theme.background + 'D9',
          },
          Platform.OS === 'web' && [
            styles.bottomBarWeb,
            // As wide as the content column on a wide window, not the whole
            // screen; the phone keeps its inset from both edges.
            {
              left: Math.max(Spacing.four, (windowWidth - MaxContentWidth) / 2),
              right: Math.max(Spacing.four, (windowWidth - MaxContentWidth) / 2),
            },
          ],
        ]}
      >
        <View style={[styles.bottomBarInner, stackedBar && styles.bottomBarStacked]}>
          <View style={[styles.bottomBarText, compactDate && styles.bottomBarTextCompact]}>
            {next ? (
              <>
                <ThemedText type="small" themeColor="textSecondary">
                  המועד הקרוב
                </ThemedText>
                <ThemedText type="smallBold" numberOfLines={compactDate ? 1 : undefined}>
                  {compactDate ? formatShowtimeCompact(next.startsAt) : formatShowtime(next.startsAt)}
                </ThemedText>
              </>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                אין מועדים זמינים
              </ThemedText>
            )}
          </View>

          {/* Opens the picker rather than jumping straight to a link. The
              bar beside it names the *soonest* date, but that is a preview,
              not the choice — `purchaseUrl` is per showtime, and a show with
              dozens of dates shouldn't have one picked for it silently.

              A show with no dates left renders nothing here rather than a
              dimmed button: the old disabled state was a control that looked
              pressable and did nothing, and there is genuinely nothing to
              book. The bar beside it already says the run has ended. */}
          {show.showtimes.length > 0 ? (
            <View style={[styles.cta, (compactDate || stackedBar) && styles.ctaCompact]}>
              <NativeButton
                label="הזמנת כרטיסים"
                variant="prominent"
                accessibilityLabel="בחירת מועד ורכישת כרטיסים"
                // A quarter over SwiftUI's own 17, and its roomier metrics
                // with it: this is the one action on the screen, and it was
                // the same size as a list row's chevron.
                fontSize={CTA_FONT_SIZE}
                // Narrow web: the regular padding, so the date beside it
                // gets the room to stay on one line.
                size={compactDate ? 'regular' : 'large'}
                height={CTA_HEIGHT}
                onPress={() => setPickerOpen(true)}
              />
            </View>
          ) : null}
        </View>
      </GlassView>

      <ShowtimePickerSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        show={show}
      />
    </ThemedView>
  );
}

/**
 * The hero: every one of the show's images as a paged carousel, with the
 * back/save/share controls floating over it.
 *
 * The reference's "View all photos" pill opens a separate gallery; this
 * shows the count as a position indicator instead and makes the hero itself
 * swipeable. Same information, one screen fewer, and no gallery route that
 * would exist only to show three images the user can already reach.
 */
function Hero({ show, onBack }: { show: Show; onBack: () => void }) {
  const theme = useTheme();
  const { width, height: windowHeight } = useWindowDimensions();
  const [index, setIndex] = useState(0);

  const heroWidth = Math.min(width, MaxContentWidth);
  // A wide browser window gets a landscape hero. At the phone's 0.9 ratio an
  // 800-wide hero was 720 tall, filling a laptop screen and pushing the
  // show's name, date and description below the fold.
  const wideWeb = Platform.OS === 'web' && width >= WebNavBreakpoint;
  // On web, never taller than 60% of the window: a phone on its side is 393
  // tall, and an 0.6-ratio hero there was 480 — more than the whole screen.
  const heroHeight = Math.round(
    Platform.OS === 'web'
      ? Math.min(heroWidth * (wideWeb ? 0.6 : 0.9), windowHeight * 0.6)
      : heroWidth * 0.9,
  );

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    // `abs`: on web the page is RTL, so the offset runs negative.
    setIndex(Math.round(Math.abs(event.nativeEvent.contentOffset.x) / heroWidth));
  }

  return (
    // Width-bound and centred on web: unbounded, the list filled the window
    // while each page stayed `heroWidth` wide, so a desktop showed one image
    // and most of the next.
    <View style={[{ height: heroHeight }, Platform.OS === 'web' && { width: heroWidth, alignSelf: 'center' }]}>
      <FlatList
        data={show.images}
        keyExtractor={(uri) => uri}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScroll}
        // react-native-web never fires `onMomentumScrollEnd`, so the counter
        // stayed at 1 after a swipe. On web it follows the scroll instead,
        // rounded to the nearest page.
        onScroll={Platform.OS === 'web' ? handleScroll : undefined}
        scrollEventThrottle={Platform.OS === 'web' ? 32 : undefined}
        getItemLayout={(_, i) => ({
          length: heroWidth,
          offset: heroWidth * i,
          index: i,
        })}
        // Indexed rather than passed the uri: `ShowPoster` takes the show and
        // picks the image itself, so the fallback has the show's name to
        // render when a page's URL fails.
        renderItem={({ index }) => (
          <ShowPoster
            show={show}
            index={index}
            style={{ width: heroWidth, height: heroHeight }}
          />
        )}
      />

      <SafeAreaView
        edges={['top']}
        style={styles.heroControls}
        pointerEvents="box-none"
      >
        <GlassControl>
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="חזרה"
            // Web only: the glass circle is 36, short of 44.
            hitSlop={Platform.OS === 'web' ? 4 : undefined}
            style={({ pressed }) => [
              styles.controlHitArea,
              pressed && styles.pressed,
            ]}
          >
            {/* `arrow-forward`, not `back`: the app is RTL, so "back" points
                rightwards. */}
            <Ionicons name="arrow-forward" size={20} color={theme.onImage} />
          </Pressable>
        </GlassControl>

        <GlassControl>
          <SaveButton showId={show.id} showName={show.name} onImage size={20} />
        </GlassControl>
      </SafeAreaView>

      {show.images.length > 1 ? (
        <GlassView
          glassEffectStyle="regular"
          colorScheme="dark"
          style={[
            styles.counter,
            // Only where there is no glass to do the work. On iOS this stays
            // undefined and the material carries it.
            isLiquidGlassAvailable() ? null : { backgroundColor: theme.scrim },
          ]}
          pointerEvents="none"
        >
          <Ionicons name="images-outline" size={14} color={theme.onImage} />
          <ThemedText type="small" style={{ color: theme.onImage }}>
            {index + 1}/{show.images.length}
          </ThemedText>
        </GlassView>
      ) : null}
    </View>
  );
}

/**
 * The screen's background: the show's own poster, blurred past recognition,
 * under a gradient that fades from clear at the top to solid at the bottom.
 *
 * Replaces the app-wide `AnimatedGradientBackground` on this screen only —
 * by covering it, never by unmounting it. That component is deliberately
 * mounted once for the app's lifetime so its animation never resets on
 * navigation, so hiding it conditionally would defeat the reason it lives in
 * the root layout at all.
 *
 * Three layers, and none of them is optional:
 *
 * 1. An opaque `theme.background` fill. Semi-transparent layers composite
 *    against *white* on both platforms when nothing opaque sits behind them
 *    — the exact bug documented in `animated-gradient-background.tsx`, which
 *    made dark mode's gradient look mostly-light. It also covers the window
 *    while the poster is still downloading, so opening the screen on a slow
 *    connection never flashes white.
 * 2. The blurred poster.
 * 3. The gradient, built from `theme.background` rather than `theme.scrim`.
 *    That difference is load-bearing: `theme.scrim` is fixed black in both
 *    themes because the text over it (`theme.onImage`) is always white. The
 *    text over *this* gradient is the theme's own `text`/`textSecondary`,
 *    which invert — so a fixed black scrim would leave light mode's dark
 *    body text sitting on near-black.
 */
function PosterBackground({ show }: { show: Show }) {
  const theme = useTheme();
  const { height } = useWindowDimensions();

  return (
    // One screen tall, anchored to the top of the scroll content. An explicit
    // height, not `absoluteFill`: the content container is taller than the
    // screen, so filling it would stretch the gradient over the whole article
    // and put the fade nowhere near where it was measured.
    <View style={[styles.posterBackground, { height }]} pointerEvents="none">
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }]}
      />

      <ShowPoster
        show={show}
        style={StyleSheet.absoluteFill}
        // No label: this is a background, and `ShowPoster`'s fallback tile
        // resolves to `theme.backgroundElement` here — a flat neutral panel
        // rather than the black the raw `<Image>` used to leave behind.
        showFallbackLabel={false}
        // Heavy on purpose. The posters are ~300x450 stretched to fill a
        // phone screen, so they arrive soft already; this pushes them the
        // rest of the way to a pure colour field, which is the point — the
        // background should read as the show's palette, not as a picture
        // competing with the sharp hero directly above it.
        blurRadius={POSTER_BLUR_RADIUS}
      />

      <LinearGradient
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        colors={[
          withAlpha(theme.background, SCRIM_ALPHAS[0]),
          withAlpha(theme.background, SCRIM_ALPHAS[1]),
          withAlpha(theme.background, SCRIM_ALPHAS[2]),
        ]}
        locations={SCRIM_LOCATIONS}
      />
    </View>
  );
}

/**
 * The circular glass puck behind a control floating over the hero image.
 *
 * `isInteractive` is what makes iOS treat it as a control rather than a
 * decorative panel — it gets the platform's own press response and the
 * Liquid Glass highlight, instead of a flat disc that merely looks like a
 * button.
 *
 * The `scrim` fallback underneath is not redundant: `GlassView` degrades to
 * a plain, fully transparent `View` on Android and web, and a white icon
 * floating directly on a pale poster with nothing behind it is invisible.
 */
function GlassControl({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <GlassView
      glassEffectStyle="regular"
      isInteractive
      style={[
        styles.controlBackdrop,
        !isLiquidGlassAvailable() && {
          backgroundColor: withAlpha(theme.scrim, 0.45),
        },
      ]}
    >
      {children}
    </GlassView>
  );
}

function DetailRow({
  icon,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  return (
    <View
      style={[styles.detailRow, { borderBottomColor: theme.backgroundElement }]}
    >
      <Ionicons name={icon} size={20} color={theme.textSecondary} />
      <View style={styles.detailRowContent}>{children}</View>
    </View>
  );
}

function CenteredState({ children }: { children: React.ReactNode }) {
  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.centered}>{children}</SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // Deliberately NOT `backgroundColor: 'transparent'`, unlike every other
    // screen in the app. The others are transparent so the app-wide
    // <AnimatedGradientBackground/> shows through; this one replaces it with
    // the show's own poster. `ThemedView` fills with `theme.background` by
    // default, which is exactly what's wanted — without an opaque base the
    // orange ambient gradient reappears below the poster block as soon as the
    // content scrolls past it. The root gradient stays mounted, only covered.
  },
  posterBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    // `paddingBottom` is set at render time — it depends on the safe-area
    // inset the floating bar is positioned against.
  },
  body: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    gap: Spacing.three,
  },
  similar: {
    // Its own separation, because it sits outside `body` and so inherits
    // none of that block's `gap` — it was flush against the review card
    // above it. Well wider than `body`'s internal spacing on purpose: this
    // is a new section rather than another paragraph of the same one, and
    // the review card above it is a filled surface, which needs more air
    // than plain text does to stop reading as part of what follows.
    paddingTop: Spacing.six,
  },
  heroControls: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: Spacing.three,
  },
  controlBackdrop: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    // Clips the glass to the circle. Without it the effect renders as a
    // square behind the round border on Android's fallback path.
    overflow: 'hidden',
  },
  // Fills the puck, so the whole circle is tappable rather than just the
  // glyph — the icon alone is well under the 44pt minimum target.
  controlHitArea: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counter: {
    position: 'absolute',
    // Clipped, or the glass fills its bounding box and squares the corners.
    overflow: 'hidden',
    bottom: Spacing.three,
    insetInlineEnd: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
    borderRadius: Spacing.three,
  },
  infoRow: {
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'flex-start',
  },
  thumbnail: {
    width: 72,
    aspectRatio: 2 / 3,
    borderRadius: Spacing.two,
  },
  infoText: {
    flex: 1,
    gap: Spacing.one,
  },
  name: {
    fontSize: 26,
    lineHeight: 32,
  },
  synopsis: {
    lineHeight: 22,
  },
  sectionTitle: {
    fontSize: 20,
    lineHeight: 26,
    paddingTop: Spacing.two,
  },
  detailRow: {
    flexDirection: 'row',
    // Centred, not `flex-start`. The icon is 20 tall and a one-line value is
    // 20 too, but a two-line one is 40 — and pinned to the top, the icon sat
    // level with the first line while the block hung below it.
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  detailRowContent: {
    flex: 1,
    // Centres a one-line value against the icon beside it.
    justifyContent: 'center',
  },
  venueLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  venueText: {
    flexShrink: 1,
  },
  ratingLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingTop: Spacing.one,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  tag: {
    textDecorationLine: 'underline',
  },
  bottomBar: {
    position: 'absolute',
    // `bottom` is set at render time from the safe-area inset.
    insetInlineStart: Spacing.four,
    insetInlineEnd: Spacing.four,
    borderRadius: Radius.container,
    // Clipped, or the glass fills its bounding box and the corners square
    // themselves off.
    overflow: 'hidden',
  },
  // Web has no glass, and the 85% fill alone let the description read
  // through the bar. Nearly opaque, blurred, and edged like a card.
  bottomBarWeb: {
    backgroundColor: Colors.background + 'F2',
    backdropFilter: 'blur(20px)',
    borderWidth: 1,
    borderColor: Colors.glassBorder,
  } as object,
  bottomBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  bottomBarText: {
    flexShrink: 1,
  },
  bottomBarStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: Spacing.two,
  },
  // react-native-web sized the shrinking column to its min-content, so the
  // date wrapped with room to spare beside the button. Let it take the rest.
  bottomBarTextCompact: {
    flexGrow: 1,
    flexBasis: 0,
  },
  ctaCompact: {
    minWidth: 0,
  },
  cta: {
    // Width comes from the content; the height is fixed so the bar it sits
    // in does not change height between shows.
    minWidth: 150,
    height: CTA_HEIGHT,
  },
  pressed: {
    opacity: 0.7,
  },
});
