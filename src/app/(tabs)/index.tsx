import { useNavigation } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Image, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedGradientBackground } from '@/components/animated-gradient-background';
import { CategoryFilterSheet } from '@/components/category-filter-sheet';
import { DateFilterSheet } from '@/components/date-filter-sheet';
import { BAR_HEIGHT, HomeTopBar } from '@/components/home-top-bar';
import { HorizontalShowSection } from '@/components/horizontal-show-section';
import { PromoBanner } from '@/components/promo-banner';
import Animated, {
  FadeIn,
  ReduceMotion,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { ShowCard } from '@/components/show-card';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Duration, Ease } from '@/constants/motion';
import { BottomTabInset, Colors, MaxContentWidth, ScreenTitleSize, Spacing } from '@/constants/theme';
import { useHomeFeed } from '@/hooks/use-home-feed';
import { usePersonalFeed } from '@/hooks/use-personal-feed';
import { useTopRated } from '@/hooks/use-top-rated';
import { NO_DATE_FILTER, showMatchesDateFilter, type DateFilter } from '@/utils/date-filter';
import type { HomeFeed } from '@/data/shows';
import type { Show } from '@/types/show';

/**
 * The slice of the tab navigator this screen actually uses.
 *
 * Hand-written rather than imported: `expo-router/unstable-native-tabs`
 * declares `tabPress` in `NativeTabNavigationEventMap` but doesn't export
 * that type. Declaring the two members used here keeps the event name
 * type-checked, which a cast on the string would not.
 */
type TabPressNavigation = {
  isFocused(): boolean;
  addListener(event: 'tabPress', callback: () => void): () => void;
};

/**
 * The screen title, sized and placed as on search and the watchlist —
 * `Spacing.five` below the safe area, 40 tall, `Spacing.three` above what
 * follows — so the title does not jump when switching tabs.
 */
const TOP_BAR_PADDING_TOP = Spacing.five;
const TITLE_HEIGHT = 40;
const TITLE_GAP = Spacing.three;

/**
 * The filter strip's resting height, and how far you scroll before it folds
 * away entirely.
 *
 * The height has to include the bar's own padding, not just the strip
 * inside it. An animated `height` overrides what the padding would have
 * sized the view to, so getting this wrong does not merely clip the bar —
 * it eats the gap under it, and the banner rides up against the filters.
 */
const TOP_BAR_HEIGHT =
  TOP_BAR_PADDING_TOP + TITLE_HEIGHT + TITLE_GAP + BAR_HEIGHT + Spacing.three;
/** As long as the bar is tall, so it folds at the speed the feed rises. */
const TOP_BAR_COLLAPSE_DISTANCE = TOP_BAR_HEIGHT;

/**
 * The fade that bridges a hard cut.
 *
 * Built once, at module scope, and not inline in the JSX: an inline
 * `FadeIn.duration(…)` chain constructs a new builder on every render, which
 * is what the Reanimated docs tell you not to do.
 *
 * Opacity only — deliberately no `FadeInDown` or any other travel. This fades
 * in content the user is *waiting for*, and moving it would mean the feed
 * arrives at its final position later than it arrives on screen. Travel is
 * right for something that appears beside what you are already reading; it is
 * wrong for the thing you opened the app to see.
 *
 * `ReduceMotion.System` because an opacity fade is the mildest thing this
 * could be, and the setting still gets to turn it off.
 */
const ENTRANCE = FadeIn.duration(Duration.entry)
  .easing(Ease.out)
  .reduceMotion(ReduceMotion.System);

/**
 * Tab 1 — Home/Discover (`app/(tabs)/index.tsx`).
 *
 * This is the feature itself, not a stub: `useHomeFeed` (backed today by
 * local mock data in `src/data/shows.ts`) returns 3 curated horizontal
 * sections ("suggested for you" / "new" / "trending"), the set of
 * categories, and the full show list — this screen just lays that out and
 * owns the one piece of local state (which category, if any, is selected).
 *
 * Tapping a show doesn't navigate anywhere yet — the show-detail screen
 * (hero image, synopsis, a "book" button into a date picker) is next
 * phase's work, deliberately not built here yet.
 */
export default function DiscoverScreen() {
  const result = useHomeFeed();
  const [dateFilter, setDateFilter] = useState<DateFilter>(NO_DATE_FILTER);
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [categorySheetOpen, setCategorySheetOpen] = useState(false);

  // Kept on the UI thread so the bar collapses in step with the finger
  // rather than a frame behind it.
  const insets = useSafeAreaInsets();

  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  const topBarStyle = useAnimatedStyle(() => {
    // Clamped: over-scrolling past the top must not invert it, and a long
    // scroll must not keep shrinking something already gone.
    const progress = Math.min(1, Math.max(0, scrollY.value / TOP_BAR_COLLAPSE_DISTANCE));

    // The inset is part of the height, because it is part of the padding.
    // Leaving it out squeezed the strip to nothing: the box was 68 tall
    // while its own top padding was already 59 for the notch, so the bar
    // rendered below its own bounds and vanished.
    const full = insets.top + TOP_BAR_HEIGHT;

    return {
      height: full * (1 - progress),
      opacity: 1 - progress,
      // Rises as it goes, so it reads as folding up behind the status bar
      // rather than simply being deleted.
      transform: [{ translateY: -full * 0.3 * progress }],
    };
  });


  const filteredShows = useMemo(() => {
    if (result.status !== 'ready') return [];
    return result.feed.all.filter((show) => {
      // Categories are OR'd within themselves but AND'd against the date:
      // picking "מחזמר" + "ילדים" + "מחר" means "a musical or a kids' show,
      // playing tomorrow" — which is what selecting both of each implies.
      const matchesCategory =
        categoryFilter.length === 0 ||
        show.categories.some((category) => categoryFilter.includes(category));
      return matchesCategory && showMatchesDateFilter(show, dateFilter);
    });
  }, [result, categoryFilter, dateFilter]);

  // Read off the feed rather than hardcoded. The reference's pill names one
  // city because that app scopes its whole catalogue to it; this app has no
  // location filter at all, and its shows span several cities — so naming
  // one of them would imply a scope that doesn't exist. If the data ever
  // does narrow to a single city, the pill says so on its own.
  const isFiltering = dateFilter.kind !== 'none' || categoryFilter.length > 0;

  /**
   * Whether this render is the one where the filter flipped.
   *
   * The header below animates on the *swap*, not on arrival. Without this it
   * animates on both — and on arrival it is already inside the screen's own
   * entrance, where two nested opacity fades multiply: each is a strong
   * ease-out on its own, but their product starts at zero velocity, which is
   * the slow start an ease-out exists to avoid.
   *
   * Render-phase state sync rather than an effect, the same pattern
   * `date-filter-sheet.tsx` and `show-poster.tsx` use to react to a changed
   * prop. An effect would land a frame after the element it needs to describe
   * has already mounted.
   */
  const [lastFiltering, setLastFiltering] = useState(isFiltering);
  const filterJustChanged = lastFiltering !== isFiltering;
  if (filterJustChanged) setLastFiltering(isFiltering);

  const listRef = useRef<FlatList<Show>>(null);
  // `useNavigation` is generic, so the shape below is what types the event
  // name. `NativeTabs` does emit `tabPress` — its own
  // `NativeTabNavigationEventMap` declares it — but that type isn't exported
  // from `expo-router/unstable-native-tabs`, so the alternative was casting
  // the string and losing any check that it's spelled right.
  const navigation = useNavigation<TabPressNavigation>();

  /**
   * Tapping the Home tab while already on Home returns to the top.
   *
   * `isFocused()` is the whole condition: `tabPress` also fires when the tab
   * is pressed to *arrive* from another tab, and yanking the list to the top
   * then would undo the position someone deliberately left it at.
   *
   * `NativeTabs` declares `canPreventDefault: false` for this event, which
   * costs nothing here — there is no navigation to prevent when the tab you
   * pressed is the one you are on.
   */
  useEffect(() => {
    const unsubscribe = navigation.addListener('tabPress', () => {
      if (!navigation.isFocused()) return;
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return unsubscribe;
  }, [navigation]);

  const locationLabel = useMemo(() => {
    if (result.status !== 'ready') return '';
    const cities = new Set(result.feed.all.map((show) => show.theater.city));
    return cities.size === 1 ? [...cities][0] : 'כל הערים';
  }, [result]);

  if (result.status === 'loading') {
    return (
      <CenteredState>
        <ActivityIndicator />
      </CenteredState>
    );
  }

  if (result.status === 'error') {
    return (
      <CenteredState>
        <ThemedText themeColor="textSecondary">
          אירעה שגיאה בטעינת ההצגות. נסו שוב מאוחר יותר.
        </ThemedText>
      </CenteredState>
    );
  }

  const { feed } = result;

  return (
    <View style={styles.safeArea}>
      {/* Mounted per screen, and that is not the duplication it looks like.

          `react-native-screens`' native tabs host paints its own container
          with `UIColor.systemBackgroundColor` — opaque black under a dark
          appearance — and `expo-router`'s `NativeTabs` exposes no
          `nativeContainerStyle` to override it, unlike its native *stack*,
          which does. So the one mounted in the root layout is behind that
          host on every tab and never visible here.

          It is `absoluteFill` with `pointerEvents="none"`, so being first
          costs no layout and takes no touches. */}
      <AnimatedGradientBackground />

      {/* Everything except the background fades in together, once, when the
          feed arrives.

          What this replaces is a hard cut: `status === 'loading'` renders a
          centred spinner and nothing else, and the moment the fetch lands,
          that is swapped for a populated screen — banner, four carousels, a
          list. Nothing bridged the two, so the screen the user actually waits
          for every cold start appeared by teleporting into place.

          The gradient is deliberately *outside* this. It is already on screen
          during the loading state (`CenteredState` mounts its own), so fading
          it in here would dip it towards transparent over nothing and flash
          the window black at the exact moment this is meant to smooth. */}
      <Animated.View style={styles.fill} entering={ENTRANCE}>
        {/* Floats over the list rather than sitting above it in flow, which
            is what lets the feed scroll *underneath* — up past the bar and on
            under the dynamic island — instead of starting below a reserved
            band and stopping at it.

            It is also outside the list, so it is not rebuilt every time the
            list header re-renders, and can fold away independently of the
            content moving under it.

            Driven by scroll position rather than a timer, the same way the
            search screen's large title is: it tracks the finger and reverses
            the moment you scroll back, instead of playing an animation at
            you. */}
        <Animated.View
          style={[styles.topBar, { paddingTop: insets.top + TOP_BAR_PADDING_TOP }, topBarStyle]}>
          {Platform.OS === 'web' ? (
            // The site's home leads with the brand instead of the tab's name:
            // the icon on the start (right) edge with the wordmark beside it.
            <View style={styles.brandRow}>
              <Image
                source={require('@/assets/images/showmi-symbol-white-small.png')}
                style={styles.brandLogo}
                accessibilityIgnoresInvertColors
                accessible={false}
              />
              <ThemedText type="title" style={[styles.title, styles.brandWord]} numberOfLines={1}>
                showmi
              </ThemedText>
            </View>
          ) : (
            <ThemedText type="title" style={styles.title} numberOfLines={1}>
              בית
            </ThemedText>
          )}
          <HomeTopBar
            locationLabel={locationLabel}
            dateFilter={dateFilter}
            categoryFilter={categoryFilter}
            onOpenDateFilter={() => setDateSheetOpen(true)}
            onOpenCategoryFilter={() => setCategorySheetOpen(true)}
            onClearAll={() => {
              setDateFilter(NO_DATE_FILTER);
              setCategoryFilter([]);
            }}
          />
        </Animated.View>

        <DateFilterSheet
          visible={dateSheetOpen}
          onClose={() => setDateSheetOpen(false)}
          value={dateFilter}
          onApply={setDateFilter}
        />

        <CategoryFilterSheet
          visible={categorySheetOpen}
          onClose={() => setCategorySheetOpen(false)}
          categories={feed.categories}
          value={categoryFilter}
          onApply={setCategoryFilter}
        />

        <Animated.FlatList
          ref={listRef}
          style={styles.list}
          onScroll={onScroll}
          scrollEventThrottle={16}
          data={filteredShows}
          keyExtractor={(show) => show.id}
          // One per row, in the 16:9 a film gets in a library rather than the
          // 2:3 a poster is printed at. The carousels above are a shelf to
          // scan; this is a list to read down, and the wide crop is what
          // makes the two read as different jobs rather than as the same grid
          // twice.
          renderItem={({ item }) => (
            <View style={styles.listItemWrapper}>
              <ShowCard show={item} width="100%" shape="wide" />
            </View>
          )}
          // The content starts below the floating bar rather than the list
          // starting below it. Same resting position, but the feed now owns
          // the whole screen and scrolls up through it.
          contentContainerStyle={[
            styles.listContent,
            { paddingTop: insets.top + TOP_BAR_HEIGHT },
          ]}
          // Filtering swaps the whole screen from browsing to results. The
          // carousels are curated subsets that ignore the filter entirely, so
          // leaving them up made most of the screen sit unchanged while the
          // user watched — which reads as the filter not working at all.
          //
          // Which is exactly why the swap needs a bridge. This header is the
          // banner plus four carousels in one state and a single count line in
          // the other: most of the screen's height appears or disappears on one
          // tap, and it used to do it between two frames.
          //
          // The `key` is what makes the fade happen at all. Without it React
          // reconciles the two branches as the same position and only swaps the
          // children, so nothing mounts and `entering` never runs. With it, the
          // old header unmounts and the new one arrives — which is what the
          // user is being shown.
          //
          // `entering` is conditional; see `filterJustChanged` for why it has to
          // be off on the first render.
          ListHeaderComponent={
            isFiltering ? (
              <Animated.View
                key="results"
                entering={filterJustChanged ? ENTRANCE : undefined}>
                <ResultsHeader count={filteredShows.length} />
              </Animated.View>
            ) : (
              <Animated.View
                key="feed"
                entering={filterJustChanged ? ENTRANCE : undefined}>
                <FeedHeader feed={feed} />
              </Animated.View>
            )
          }
          ListEmptyComponent={
            <ThemedText themeColor="textSecondary" style={styles.emptyFilterText}>
              {emptyMessage(dateFilter, categoryFilter)}
            </ThemedText>
          }
        />
      </Animated.View>
    </View>
  );
}

/**
 * Everything above the "all shows" list: the hero promo carousel and the 3
 * curated rows.
 *
 * A component rather than the inline JSX element this used to be — an
 * element is rebuilt on every render of the screen, which means every
 * category tap was rebuilding the carousel and all 3 horizontal lists even
 * though none of them depend on the selected category.
 */
/**
 * What sits above the list while a filter is active.
 *
 * Deliberately not "כל ההצגות" — that heading is a claim, and it stops being
 * true the moment anything is filtered. The count is the useful part: it
 * tells the user their tap did something even when the answer is small.
 */
function ResultsHeader({ count }: { count: number }) {
  return (
    <View style={styles.resultsHeader}>
      <ThemedText type="subtitle" style={styles.allShowsTitle}>
        {count === 1 ? 'הצגה אחת' : `${count} הצגות`}
      </ThemedText>
    </View>
  );
}

/**
 * The message for an empty result, named after what the user actually did.
 *
 * The old copy always blamed the category, including when no category was
 * selected and the date alone had emptied the list.
 */
function emptyMessage(dateFilter: DateFilter, categoryFilter: string[]): string {
  const byDate = dateFilter.kind !== 'none';
  const byCategory = categoryFilter.length > 0;

  if (byDate && byCategory) return 'אין הצגות בקטגוריות האלה בתאריכים שבחרת.';
  if (byDate) return 'אין הצגות בתאריכים שבחרת.';
  if (byCategory) return 'אין הצגות בקטגוריות האלה כרגע.';
  return 'אין הצגות להצגה כרגע.';
}

function FeedHeader({ feed }: { feed: HomeFeed }) {
  // Per-user, and deliberately not part of `feed`: that one is cached and
  // shared by every screen, so personalised rows cannot live in it.
  const personal = usePersonalFeed();
  const topRated = useTopRated(feed.all);

  return (
    <View style={styles.header}>
      <PromoBanner promos={feed.promos} />

      {/* No subtitle. The row used to explain itself ("על סמך קומדיה");
          Noam took it out, so the heading stands alone. `reason` is still
          computed — it is what tells the row whether it managed to
          personalise at all — it just no longer shows. */}
      <HorizontalShowSection title="מוצעים עבורך" shows={personal.suggested} variant="featured" />

      {/* From real reviews only; absent until there are some. */}
      <HorizontalShowSection title="המדורגות ביותר" shows={topRated} />

      {/* Renders nothing when empty, which is most accounts most of the
          time — a heading over no shows would be an invitation to a row
          that does not exist. */}
      <HorizontalShowSection
        title="זה שראית לא אומר שאי אפשר שוב"
        shows={personal.again}
      />

      <HorizontalShowSection title="חדש ומעניין" shows={feed.fresh} />
      <HorizontalShowSection title="מובילים" shows={feed.trending} />

      <ThemedText type="subtitle" style={styles.allShowsTitle}>
        כל ההצגות
      </ThemedText>
    </View>
  );
}

function CenteredState({ children }: { children: ReactNode }) {
  return (
    <ThemedView style={styles.centered}>
      {/* The loading and error states are roots of their own and never
          render the screen above, so they need the background too — see the
          note there for why every tab mounts its own. */}
      <AnimatedGradientBackground />
      <SafeAreaView style={styles.centeredInner}>{children}</SafeAreaView>
    </ThemedView>
  );
}

// `CategoriesRow` used to live here. It moved into `HomeTopBar`, where the
// same chips now sit beside the location pill instead of below the carousel.

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  // The wrapper that fades in. It has to claim the height the list used to
  // claim from the root directly, or everything inside it collapses.
  fill: {
    flex: 1,
  },
  list: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  listContent: {
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.three,
  },
  // The top bar sits above the list now, so it owns the spacing that used
  // to be `header`'s `paddingTop` (which existed to push the old "גלה"
  // title down off the safe area — there's no title here any more).
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    // Above the list it floats over.
    zIndex: 10,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingBottom: Spacing.three,
    gap: TITLE_GAP,
  },
  // Same size as the search and watchlist titles. Padded by itself rather
  // than through `topBar`, because the strip below it runs closer to the
  // edges than the page's text does.
  title: {
    fontSize: ScreenTitleSize,
    lineHeight: TITLE_HEIGHT,
    paddingHorizontal: Spacing.four,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    height: TITLE_HEIGHT,
    paddingHorizontal: Spacing.four,
  },
  brandWord: {
    color: Colors.text,
    // The row carries the inset now.
    paddingHorizontal: 0,
  },
  brandLogo: {
    // The white symbol on its own, no tile behind it.
    width: 32,
    height: 32,
  },
  header: {
    gap: Spacing.five,
    paddingBottom: Spacing.two,
  },
  resultsHeader: {
    paddingBottom: Spacing.two,
  },
  allShowsTitle: {
    fontSize: 20,
    lineHeight: 26,
    paddingHorizontal: Spacing.four,
  },
  listItemWrapper: {
    paddingHorizontal: Spacing.four,
  },
  listSeparator: {
    height: Spacing.four,
  },
  emptyFilterText: {
    paddingHorizontal: Spacing.four,
    textAlign: 'center',
  },
  centered: {
    flex: 1,
  },
  centeredInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.five,
  },
});
