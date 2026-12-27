import Ionicons from '@expo/vector-icons/Ionicons';
import { ForwardChevron } from '@/constants/icons';
import { GlassView } from 'expo-glass-effect';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SymbolView } from 'expo-symbols';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState, type RefObject } from 'react';
import { ActivityIndicator, I18nManager, Keyboard, Platform, StyleSheet, TextInput, type TextInputInstance, View } from 'react-native';

import { Pressable } from '@/components/pressable';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeInLeft,
  FadeInRight,
  ReduceMotion,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AnimatedGradientBackground } from '@/components/animated-gradient-background';
import { PersonRow } from '@/components/person-row';
import { PosterGrid } from '@/components/poster-grid';
import { PressableScale } from '@/components/pressable-scale';
import { RecentRow, recentKey } from '@/components/recent-row';
import { SegmentedPill, type SegmentedOption } from '@/components/segmented-pill';
import { ShowListItem } from '@/components/show-list-item';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { AllShowsTint, BottomTabInset, CategoryPhotoAlphas, CategoryPhotoLocations, categoryTint, Colors, Fonts, Radius, ScreenTitleSize, Spacing } from '@/constants/theme';
import { withAlpha } from '@/constants/gradient-palette';
import { ANY_CATEGORY, pickCategoryImages } from '@/data/category-images';
import { useHomeFeed } from '@/hooks/use-home-feed';
import { usePeopleSearch, MIN_PEOPLE_QUERY, type PeopleSearch } from '@/hooks/use-people-search';
import { useRecentSearches } from '@/hooks/use-recent-searches';
import { useTheme } from '@/hooks/use-theme';
import { useWatchlist } from '@/hooks/use-watchlist';
import { VISIBLE_RECENT, type RecentEntry } from '@/data/recent-searches';
import type { Show } from '@/types/show';
import { selected } from '@/utils/haptics';
import {
  addDays,
  showMatchesDateFilter,
  todayKey,
  weekendRange,
  type DateFilter,
} from '@/utils/date-filter';

type QuickFilter = 'today' | 'tomorrow' | 'weekend';

/**
 * The tile that means "no category at all".
 *
 * A sentinel rather than a separate piece of state, so the grid stays one
 * uniform list of tiles and `isSearching` keeps working unchanged — picking
 * it enters results mode exactly like picking a real category, it just
 * matches everything once it gets there.
 *
 * It is a category name no theatre will ever publish, which is what makes it
 * safe to reserve.
 */
const ALL_SHOWS = '\u0000all';

/**
 * How many real categories are shown before the "all shows" tile.
 *
 * Five plus that one makes six, which lays out as an even 2x3 rather than
 * the ragged last row the full list produced — the catalogue has a long
 * tail of categories with one or two shows in them, and a tile promising
 * "מופע מחווה" that opens onto a single result is worse than not offering it.
 * The tail is still reachable: the shows are in the catalogue and the text
 * search finds them.
 */
const TOP_CATEGORIES = 5;

type SearchScope = 'shows' | 'people';

const SCOPES: SegmentedOption<SearchScope>[] = [
  { value: 'shows', label: 'הצגות' },
  { value: 'people', label: 'אנשים' },
];

/** Entry duration for search mode's controls. Short, and no overshoot. */
const ENTRY_MS = 180;

/**
 * How the category grid arrives when search mode is left.
 *
 * Entering search already animates — the scope toggle and quick filters fade
 * in as the keyboard rises. Leaving it had nothing: the grid simply existed
 * again, which made the screen feel like it had jumped rather than moved.
 * The tiles now rise into place, so the two directions are a pair.
 *
 * `FadeInDown` is the one that floats *up*: it starts 25pt below its resting
 * place and travels to it. The name describes the axis, not the direction of
 * travel, and `FadeInUp` — which drops in from above — is the opposite of
 * what this wants.
 */
const GRID_ENTRY_MS = 320;

/** Between one tile and the next, so the grid assembles rather than blinks. */
const GRID_STAGGER_MS = 45;

/** The large title's height, and how far you scroll before it's fully gone. */
const TITLE_HEIGHT = 40;
const TITLE_COLLAPSE_DISTANCE = 56;

/**
 * The worklet `useAnimatedScrollHandler` produces. Both lists take one so the
 * collapsing title tracks whichever is on screen, without either of them
 * knowing what it drives.
 */
type ScrollHandler = ReturnType<typeof useAnimatedScrollHandler>;

/**
 * The three one-tap filters under the search field.
 *
 * The reference app puts price brackets here ("Under $49"). This app's `Show`
 * has no price field at all, so those would be invented numbers attached to
 * nothing. Dates are the equivalent one-tap narrowing that *is* backed by real
 * data — `showtimes` — and they reuse the same helpers and the same
 * `showMatchesDateFilter` the Home screen's date sheet already runs on.
 */
const QUICK_FILTERS: { value: QuickFilter; label: string; toFilter: () => DateFilter }[] = [
  { value: 'today', label: 'היום', toFilter: () => ({ kind: 'day', day: todayKey() }) },
  { value: 'tomorrow', label: 'מחר', toFilter: () => ({ kind: 'day', day: addDays(todayKey(), 1) }) },
  { value: 'weekend', label: 'סופ״ש', toFilter: () => ({ kind: 'range', ...weekendRange() }) },
];

/**
 * Tab 2 — Search (`app/(tabs)/search.tsx`).
 *
 * Free-text search over the aggregated catalogue by show name, venue and
 * city, plus one-tap date filters and a category grid.
 *
 * Accepts a `category` route param, which is what the show-detail screen's
 * tappable genre tags navigate with. Before this screen read it those links
 * went nowhere — they pushed to a stub that ignored the parameter.
 */
export default function SearchScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ category?: string; q?: string }>();
  const router = useRouter();
  const result = useHomeFeed();
  const { recent, recordQuery, recordShow, clear } = useRecentSearches();
  const watchlist = useWatchlist();

  const [query, setQuery] = useState(params.q ?? '');

  // Re-seeds the field when the history screen navigates here with a query.
  // This tab is already mounted by then, so `useState`'s initial value has
  // long since been read and cannot do it. Adjusting state during render on
  // a changed input is React's own documented pattern for this — and unlike
  // an effect it applies before the user ever sees the stale field.
  const [lastParamQuery, setLastParamQuery] = useState(params.q);
  if (params.q !== lastParamQuery) {
    setLastParamQuery(params.q);
    if (params.q) setQuery(params.q);
  }
  const [quick, setQuick] = useState<QuickFilter | null>(null);
  // What the field is searching. People search used to be its own screen,
  // reached from settings — which is a strange place to look for a person,
  // and meant the app had two search fields that behaved differently.
  const [scope, setScope] = useState<SearchScope>('shows');
  // Whether the field has focus — which is what the screen's two modes hinge
  // on. At rest the screen is for browsing; once the keyboard is up it is for
  // searching, and the category grid gives its space to results.
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<TextInputInstance>(null);

  // Scroll offset, kept on the UI thread so the title collapses in step with
  // the finger instead of a frame behind it.
  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  const titleStyle = useAnimatedStyle(() => {
    // Clamped, so over-scrolling past the top can't invert it and a long
    // scroll can't keep shrinking something already gone.
    const progress = Math.min(1, Math.max(0, scrollY.value / TITLE_COLLAPSE_DISTANCE));
    return {
      height: TITLE_HEIGHT * (1 - progress),
      opacity: 1 - progress,
      // Rises as it goes, so it reads as folding up behind the field rather
      // than simply being deleted.
      transform: [{ translateY: -TITLE_HEIGHT * 0.35 * progress }],
    };
  });
  // Seeded from the route param, then owned locally — so arriving from a
  // genre tag pre-filters the screen, but tapping another category here
  // still works normally rather than being pinned to the URL.
  const [category, setCategory] = useState<string | null>(params.category ?? null);

  const allShows = useMemo(
    () => (result.status === 'ready' ? result.feed.all : []),
    [result],
  );
  // Memoised for the same reason `allShows` above is: the `[]` for a feed
  // that has not loaded is a fresh array each render, which would make the
  // seeded image picking below rerun — and repick — on every pass.
  const categories = useMemo(
    () => (result.status === 'ready' ? result.feed.categories : []),
    [result],
  );

  const dateFilter = quick ? QUICK_FILTERS.find((f) => f.value === quick)!.toFilter() : null;
  const trimmed = query.trim();
  const isSearching =
    scope === 'people' ? trimmed.length > 0 : trimmed.length > 0 || quick !== null || category !== null;

  // Passed an empty query while the shows tab is selected, so switching to
  // shows stops the debounce timer rather than leaving one request in flight
  // for a list nobody is looking at.
  const people = usePeopleSearch(scope === 'people' ? query : '');

  /**
   * One photo per tile, chosen once per session.
   *
   * Memoised on the catalogue and the watchlist rather than recomputed per
   * render — not for speed, but because the picking is seeded and rerunning
   * it is only free as long as nothing it depends on has moved.
   */
  const categoryImages = useMemo(() => {
    const preferredIds = new Set([...watchlist.wantIds, ...watchlist.seenIds]);

    // Picked for the whole grid in one call: "every tile has a photo" and
    // "no photo twice" are facts about the set, and a per-tile call cannot
    // see the set. Names are mapped to `null` for the all-shows tile and
    // back again, since that is how the picker spells "any category".
    const tiles = [...categories.slice(0, TOP_CATEGORIES), ALL_SHOWS];
    const picked = pickCategoryImages({
      shows: allShows,
      categories: tiles.map((name) => (name === ALL_SHOWS ? ANY_CATEGORY : name)),
      preferredIds,
    });

    return new Map(
      tiles
        .map((name) => [name, picked.get(name === ALL_SHOWS ? ANY_CATEGORY : name)] as const)
        .filter((entry): entry is readonly [string, string] => !!entry[1]),
    );
  }, [allShows, categories, watchlist.wantIds, watchlist.seenIds]);

  const results = useMemo(() => {
    if (!isSearching) return [];
    return allShows.filter((show) => {
      const matchesText =
        trimmed.length === 0 ||
        show.name.includes(trimmed) ||
        show.theater.name.includes(trimmed) ||
        show.theater.city.includes(trimmed);
      const matchesCategory =
        !category || category === ALL_SHOWS || show.categories.includes(category);
      const matchesDate = !dateFilter || showMatchesDateFilter(show, dateFilter);
      return matchesText && matchesCategory && matchesDate;
    });
    // `dateFilter` is rebuilt every render, so it can't be a dependency —
    // `quick`, which it is derived from, is the value that actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allShows, trimmed, category, quick, isSearching]);

  /**
   * A result was opened.
   *
   * Records the *show*, not the query that found it. Coming back and seeing
   * the name you tapped, and being able to tap it again to reopen it, is
   * more use than being offered the text you typed to find it once.
   */
  function openShow(show: Show) {
    recordShow(show.id, show.name);
  }

  function clearAll() {
    setQuery('');
    setQuick(null);
    setCategory(null);
  }

  /**
   * Leaves search mode. Reached three ways, all of which mean the same thing:
   * the cancel button, the keyboard's search key, and a tap on empty space.
   *
   * Blurring is what actually dismisses the keyboard; `setFocused(false)` only
   * mirrors it for rendering. Both are needed — `onBlur` fires for the first
   * two, but a tap on dead space has to drive the input directly.
   */
  function exitSearch() {
    // Record here, not only on the keyboard's search key. Results update as
    // you type, so there was never a reason to press it — which meant the
    // recents list could never fill up, and the whole section looked broken.
    // Leaving search mode with something typed *is* the completed search.
    //
    // This alone was still not enough: it does not run when the user leaves
    // by tapping a result, which is the commonest way to finish a search and
    // recorded nothing at all. That path is handled by `openShow` below.
    if (trimmed) recordQuery(trimmed);
    inputRef.current?.blur();
    // `blur()` alone was not putting the keyboard away. It gives up first
    // responder on the field, which is enough when the field is what holds
    // the keyboard — and is not when anything else has taken it, which is
    // the case after a tap on the cancel button. `Keyboard.dismiss()` asks
    // the system directly and is the one that always works.
    Keyboard.dismiss();
    setFocused(false);
  }

  return (
    <ThemedView style={styles.container}>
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

      <SafeAreaView style={styles.safeArea}>
        {/* Folds away as the list moves up, leaving the field pinned. This is
            the platform's own large-title behaviour rather than an effect:
            it is driven by scroll position, not by a timer, so it tracks the
            finger and reverses the moment you scroll back. */}
        <Animated.View style={titleStyle}>
          <ThemedText type="title" style={styles.title} numberOfLines={1}>
            חיפוש
          </ThemedText>
        </Animated.View>

        <SearchField
          inputRef={inputRef}
          value={query}
          onChangeText={setQuery}
          placeholder={scope === 'people' ? 'שם או שם משתמש' : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmit={exitSearch}
          onCancel={focused ? exitSearch : undefined}
          onClear={query.length > 0 ? () => setQuery('') : undefined}
        />

        {/* Appears with the keyboard, like the quick filters below it. At
            rest this screen is for browsing shows, and a scope toggle over
            an idle category grid would be answering a question nobody has
            asked yet. It stays while the people tab is active, since that is
            the only way back. */}
        {focused || scope === 'people' ? (
          <Animated.View
            entering={FadeIn.duration(ENTRY_MS).reduceMotion(ReduceMotion.System)}
            style={styles.scopeRow}>
            <SegmentedPill
              options={SCOPES}
              value={scope}
              onChange={(next) => {
                // The tick a picker makes. It marks that the *field below
                // now means something else*, which is the one thing about
                // this control a user could otherwise miss.
                selected();
                setScope(next);
              }}
            />
          </Animated.View>
        ) : null}

        {/* Dates narrow a list of shows. They mean nothing for a list of
            people, so they are not offered there. */}
        {focused && scope === 'shows' ? (
          <QuickFilterRow selected={quick} onSelect={setQuick} />
        ) : null}

        {category && scope === 'shows' ? (
          <Pressable onPress={() => setCategory(null)} accessibilityRole="button" style={styles.activeCategory}>
            <ThemedText type="small" themeColor="primary">
              {category === ALL_SHOWS ? 'כל ההצגות' : `קטגוריה: ${category}`}
            </ThemedText>
            <Ionicons name="close-circle" size={16} color={theme.primary} />
          </Pressable>
        ) : null}

        {scope === 'people' ? (
          <PeopleResults state={people} onScroll={scrollHandler} onDismiss={exitSearch} />
        ) : isSearching ? (
          <Results
            shows={results}
            onClear={clearAll}
            onScroll={scrollHandler}
            onDismiss={exitSearch}
            onOpenShow={openShow}
          />
        ) : (
          <Browse
            // The grid steps aside once the keyboard is up, so results have
            // the room. Recent searches stay: they are the fastest way to
            // fill a field you have just focused.
            categories={focused ? [] : categories}
            categoryImages={categoryImages}
            recent={recent}
            onPickRecent={(entry) => {
              // A query goes back into the field; a show opens. Two kinds of
              // row, two different things to do with them.
              if (entry.kind === 'query') setQuery(entry.text);
              else router.push({ pathname: '/show/[id]', params: { id: entry.id } });
            }}
            onClearRecent={clear}
            onOpenHistory={() => router.push('/search-history')}
            onPickCategory={setCategory}
            onScroll={scrollHandler}
            onDismiss={exitSearch}
          />
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

function SearchField({
  inputRef,
  value,
  onChangeText,
  onFocus,
  onBlur,
  onSubmit,
  onCancel,
  onClear,
  placeholder,
}: {
  inputRef: RefObject<TextInputInstance | null>;
  value: string;
  onChangeText: (value: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onSubmit: () => void;
  /** Present only while focused; leaves search mode. */
  onCancel?: () => void;
  onClear?: () => void;
  /** Overrides the default, which describes searching shows. */
  placeholder?: string;
}) {
  const theme = useTheme();
  // Web only: the capsule draws the focus ring itself, in place of the
  // browser's rectangular outline on the input.
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.searchRow}>
      {/* iOS's own search idiom: a filled capsule, not a hairline-outlined
          box. The `TextInput` inside it was always a native UIKit field —
          React Native does not draw its own — so what read as un-native here
          was the chrome around it, which is what changed.

          Not `@expo/ui`'s SwiftUI `TextField`, which was the other option:
          it exposes no submit callback, so the keyboard's Search key would
          stop working, and its hosted first-responder handling carries a
          known UIKit bug that its own source documents a workaround for.
          That would be differently native, not more so. */}
      <GlassView
        style={[
          styles.searchField,
          Platform.OS === 'web' && [styles.searchFieldWeb, focused && { borderColor: theme.primary }],
        ]}
        glassEffectStyle="regular"
        isInteractive>
        <SymbolView
          name="magnifyingglass"
          size={17}
          tintColor={theme.textSecondary}
          // Android and web have no SF Symbols; the vector icon stands in.
          fallback={<Ionicons name="search-outline" size={18} color={theme.textSecondary} />}
        />
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => {
            setFocused(true);
            onFocus();
          }}
          onBlur={() => {
            setFocused(false);
            onBlur();
          }}
          onSubmitEditing={onSubmit}
          returnKeyType="search"
          placeholder={placeholder ?? 'חיפוש הצגות, אולמות או ערים'}
          placeholderTextColor={theme.textSecondary}
          style={[styles.searchInput, { color: theme.text }, Platform.OS === 'web' && styles.searchInputWeb]}
          accessibilityLabel="חיפוש"
        />
        {onClear ? (
          <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel="ניקוי החיפוש" hitSlop={Platform.OS === 'web' ? 14 : Spacing.two}>
            <Ionicons name="close-circle" size={17} color={theme.textSecondary} />
          </Pressable>
        ) : null}
      </GlassView>

      {/* Enters from the trailing edge, alongside the chips below it — the
          same gesture, so the whole search mode arrives as one move. */}
      {onCancel ? (
        <Animated.View
          entering={(I18nManager.isRTL ? FadeInRight : FadeInLeft)
            .duration(ENTRY_MS)
            .reduceMotion(ReduceMotion.System)}>
          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            hitSlop={Platform.OS === 'web' ? { top: 11, bottom: 11, left: 8, right: 8 } : Spacing.two}>
            <ThemedText type="small" themeColor="primary">
              ביטול
            </ThemedText>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * The three date chips, entering from the edge each one sits nearest.
 *
 * The outer chips slide in from their own side and the middle one just
 * fades, so the row assembles toward its centre rather than marching in from
 * one end. 180ms with no overshoot — this is a control appearing, not an
 * effect.
 *
 * `translateX` is not mirrored by `I18nManager`, so the sign has to be
 * flipped by hand: under RTL the first chip is the rightmost one, and
 * "nearest edge" means the opposite direction from LTR.
 */
function QuickFilterRow({
  selected,
  onSelect,
}: {
  selected: QuickFilter | null;
  onSelect: (value: QuickFilter | null) => void;
}) {
  const middle = (QUICK_FILTERS.length - 1) / 2;

  return (
    <View style={styles.quickRow}>
      {QUICK_FILTERS.map((filter, index) => {
        const side = Math.sign(index - middle) * (I18nManager.isRTL ? -1 : 1);
        const entering = (side > 0 ? FadeInRight : side < 0 ? FadeInLeft : FadeIn)
          .duration(ENTRY_MS)
          // Honours the OS setting, the same as the ambient gradient does.
          .reduceMotion(ReduceMotion.System);

        return (
          <Animated.View key={filter.value} entering={entering} style={styles.quickChipWrapper}>
            <QuickChip
              label={filter.label}
              selected={selected === filter.value}
              onPress={() => onSelect(selected === filter.value ? null : filter.value)}
            />
          </Animated.View>
        );
      })}
    </View>
  );
}

function QuickChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.quickChip,
        { backgroundColor: selected ? theme.primarySoft : theme.backgroundElement },
        selected && { borderColor: theme.primary },
        pressed && styles.pressed,
      ]}>
      <ThemedText type={selected ? 'smallBold' : 'small'} themeColor={selected ? 'primary' : 'text'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function Results({
  shows,
  onClear,
  onScroll,
  onDismiss,
  onOpenShow,
}: {
  shows: Show[];
  onClear: () => void;
  onScroll: ScrollHandler;
  onDismiss: () => void;
  /** Opening a result is the commonest way to finish a search, so it is the
   *  one that most needs recording. */
  onOpenShow: (show: Show) => void;
}) {
  if (shows.length === 0) {
    return (
      <View style={styles.emptyState}>
        <ThemedText type="smallBold" style={styles.centered}>
          לא נמצאו הצגות
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.centered}>
          נסו שם אחר, או נקו את הסינון.
        </ThemedText>
        <Pressable onPress={onClear} accessibilityRole="button" style={({ pressed }) => [pressed && styles.pressed]}>
          <ThemedText type="smallBold" themeColor="primary">
            ניקוי הסינון
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  return (
    <Animated.ScrollView
      contentContainerStyle={styles.resultsContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      // Dragging the list puts the keyboard away, which is what a reader
      // scrolling results wants anyway.
      keyboardDismissMode="on-drag"
      onScroll={onScroll}
      scrollEventThrottle={16}>
      <ThemedText type="small" themeColor="textSecondary">
        {shows.length} תוצאות
      </ThemedText>
      {shows.map((show) => (
        <ShowListItem key={show.id} show={show} onOpen={() => onOpenShow(show)} />
      ))}
      <DismissFiller onPress={onDismiss} />
    </Animated.ScrollView>
  );
}

/**
 * People matching the query.
 *
 * Every message here is careful about one thing: it never claims a person
 * does not exist. Only profiles their owners have opened are searchable, so
 * "no results" and "there is someone here who keeps their profile closed"
 * are the same answer — and saying otherwise would turn this field into a
 * way to test which usernames are taken.
 */
function PeopleResults({
  state,
  onScroll,
  onDismiss,
}: {
  state: PeopleSearch;
  onScroll: ScrollHandler;
  onDismiss: () => void;
}) {
  const theme = useTheme();

  return (
    <Animated.ScrollView
      contentContainerStyle={styles.peopleContent}
      showsVerticalScrollIndicator={false}
      // `handled` rather than `on-drag`: a tap on a person has to open them,
      // not just put the keyboard away and make the user tap twice.
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      onScroll={onScroll}
      scrollEventThrottle={16}>
      {state.phase === 'idle' ? (
        <ThemedText type="small" themeColor="textSecondary">
          {`הקלידו ${MIN_PEOPLE_QUERY} תווים לפחות. אפשר למצוא רק אנשים שפתחו את הפרופיל שלהם.`}
        </ThemedText>
      ) : state.phase === 'searching' ? (
        <ActivityIndicator color={theme.primary} />
      ) : state.phase === 'failed' ? (
        <ThemedText type="small" themeColor="textSecondary">
          לא הצלחנו לחפש. בדקו את החיבור ונסו שוב.
        </ThemedText>
      ) : state.results.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          לא נמצאו תוצאות. ייתכן שהפרופיל סגור.
        </ThemedText>
      ) : (
        state.results.map((person) => <PersonRow key={person.id} person={person} />)
      )}

      <DismissFiller onPress={onDismiss} />
    </Animated.ScrollView>
  );
}

/**
 * The "tap empty space to leave search" target.
 *
 * Inside the scroll content and growing to fill whatever is left, rather than
 * wrapped around the list. Wrapping it was the first attempt, and the
 * `Pressable` swallowed the scroll gesture outright — the category grid
 * simply could not be scrolled to, which looked like the grid being cut off.
 */
function DismissFiller({ onPress }: { onPress: () => void }) {
  return <Pressable style={styles.dismissFiller} onPress={onPress} accessible={false} />;
}

function Browse({
  categories,
  categoryImages,
  recent,
  onPickRecent,
  onClearRecent,
  onOpenHistory,
  onPickCategory,
  onScroll,
  onDismiss,
}: {
  categories: string[];
  /** Category name to production photo. Missing means no usable image. */
  categoryImages: Map<string, string>;
  recent: readonly RecentEntry[];
  onPickRecent: (entry: RecentEntry) => void;
  onClearRecent: () => void;
  onOpenHistory: () => void;
  onPickCategory: (category: string) => void;
  onScroll: ScrollHandler;
  onDismiss: () => void;
}) {
  return (
    <Animated.ScrollView
      contentContainerStyle={styles.browseContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      onScroll={onScroll}
      scrollEventThrottle={16}>
      {recent.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <ThemedText type="subtitle" style={styles.sectionTitle}>
              אחרונים
            </ThemedText>
            <Pressable onPress={onClearRecent} accessibilityRole="button" hitSlop={Spacing.two}>
              <ThemedText type="small" themeColor="primary">
                ניקוי
              </ThemedText>
            </Pressable>
          </View>

          {/* A plain list, not chips. These are things the user typed or
              opened, of unpredictable length; pills would wrap into a ragged
              block and read as filters rather than history. */}
          {recent.slice(0, VISIBLE_RECENT).map((entry) => (
            <RecentRow key={recentKey(entry)} entry={entry} onPress={() => onPickRecent(entry)} />
          ))}

          {/* Only once something is actually hidden. A permanent link to a
              screen showing the same five rows is a promise of more that
              isn't there. */}
          {recent.length > VISIBLE_RECENT ? (
            <Pressable
              onPress={onOpenHistory}
              accessibilityRole="button"
              style={({ pressed }) => [styles.historyLink, pressed && styles.pressed]}>
              <ThemedText type="smallBold" themeColor="primary">
                היסטוריית חיפושים מלאה
              </ThemedText>
              <Ionicons name={ForwardChevron} size={16} color={Colors.primary} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* No heading over the grid: the cards name their own categories, so a
          label above them only repeats what they already say. */}
      {categories.length > 0 ? (
        <View style={styles.section}>
          <PosterGrid columns={2} gap={Spacing.three}>
            {[...categories.slice(0, TOP_CATEGORIES), ALL_SHOWS].map((name, index) => (
              <Animated.View
                key={name}
                entering={FadeInDown.delay(index * GRID_STAGGER_MS)
                  .duration(GRID_ENTRY_MS)
                  .reduceMotion(ReduceMotion.System)}>
                <CategoryCard
                  name={name}
                  image={categoryImages.get(name)}
                  onPress={() => onPickCategory(name)}
                />
              </Animated.View>
            ))}
          </PosterGrid>
        </View>
      ) : null}

      <DismissFiller onPress={onDismiss} />
    </Animated.ScrollView>
  );
}

function CategoryCard({
  name,
  image,
  onPress,
}: {
  name: string;
  /** A production photo from the category, or undefined if it has none. */
  image?: string;
  onPress: () => void;
}) {
  const isAll = name === ALL_SHOWS;
  const label = isAll ? 'כל ההצגות' : name;

  // The "all" tile is the app's own purple rather than one of the content
  // tints. It is not a genre sitting alongside the others — it is the way
  // out of them — and giving it a seventh colour would hide that.
  const [from, to] = isAll ? ([AllShowsTint, AllShowsTint] as const) : categoryTint(name);

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={isAll ? 'כל ההצגות' : `הצגות בקטגוריה ${name}`}
      style={styles.categoryCard}>
      {image ? (
        <Image
          source={{ uri: image }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
          // Decoration: the label beside it already names the category, and
          // announcing a production photo here would just be noise.
          accessible={false}
        />
      ) : null}

      {/* Over the photo, ramped so the bottom — where the label is — carries
          the contrast. With no photo the same gradient is simply the card's
          colour, which is what these tiles looked like before. See
          `CategoryPhotoAlphas` for the measurements. */}
      <LinearGradient
        style={StyleSheet.absoluteFill}
        colors={[
          withAlpha(from, CategoryPhotoAlphas[0]),
          withAlpha(from, CategoryPhotoAlphas[1]),
          withAlpha(to, CategoryPhotoAlphas[2]),
        ]}
        locations={[...CategoryPhotoLocations]}
      />

      <ThemedText type="smallBold" style={[styles.categoryLabel, { color: Colors.onImage }]} numberOfLines={2}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // Transparent so the app-wide <AnimatedGradientBackground/> (mounted in
    // the root layout, behind every screen) shows through.
    backgroundColor: 'transparent',
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.five,
    // No bottom padding. It used to reserve room for the tab bar here, which
    // ended the *scroll viewport* above the bar and left a dead black band
    // the list could never reach into — the last card was clipped with empty
    // space below it. The inset moved into each list's own
    // `contentContainerStyle`, so the list now runs to the screen's edge and
    // only its content stops clear of the bar.
    gap: Spacing.three,
  },
  title: {
    fontSize: ScreenTitleSize,
    lineHeight: 40,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  searchField: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    // The capsule iOS uses for search, rather than the outlined box this
    // was. No border: glass reads as a surface through its own refraction,
    // and a hairline on top of it is the thing that made it look drawn.
    borderRadius: Spacing.five,
    paddingHorizontal: Spacing.three,
    overflow: 'hidden',
  },
  // `GlassView` is a plain View on web, so the capsule would have no surface
  // at all: give it the raised fill, and a border that turns `primary` on
  // focus.
  searchFieldWeb: {
    backgroundColor: Colors.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
  },
  searchInputWeb: {
    // An empty input gets `dir="auto"` from react-native-web and resolves to
    // LTR, which put the Hebrew placeholder on the left. And the browser's
    // own focus rectangle is replaced by the capsule's border above.
    textAlign: 'right',
    outlineStyle: 'none',
  } as object,
  quickChipWrapper: {
    // Each chip animates on its own wrapper, so the row's own layout is
    // untouched by the entrance.
    flexShrink: 1,
  },
  dismissFiller: {
    // Grows into whatever the content leaves over, so "empty space" is a real
    // target even on a short list — and nothing at all when the list is long.
    flexGrow: 1,
    minHeight: Spacing.six,
  },
  searchInput: {
    flex: 1,
    fontSize: 17,
    // `TextInput` does not inherit the app's font the way `ThemedText` does.
    fontFamily: Fonts.body,
    paddingVertical: Spacing.two + Spacing.one,
    // RN defaults to 'left'; the rest of the app right-aligns through
    // `ThemedText`, which a raw `TextInput` doesn't go through.
    textAlign: 'auto',
  },
  quickRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  quickChip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.five,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  activeCategory: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  scopeRow: {
    paddingBottom: Spacing.one,
  },
  peopleContent: {
    gap: Spacing.two,
    flexGrow: 1,
    paddingBottom: BottomTabInset + Spacing.three,
  },
  resultsContent: {
    gap: Spacing.four,
    // Clears the floating tab bar. On the content, not the viewport, so the
    // list scrolls the whole height of the screen.
    paddingBottom: BottomTabInset + Spacing.four,
  },
  browseContent: {
    gap: Spacing.five,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  section: {
    gap: Spacing.two,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 20,
    lineHeight: 26,
  },
  historyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingTop: Spacing.two,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    // The columns are spaced by `space-between` rather than a `gap`. A 16pt
    // column gap on top of two 48% cards overflows the track on every phone
    // size — 347pt of an available 345 on an iPhone 15 — so the row wrapped
    // to one card, and `flexGrow` then stretched that card to full width.
    // Letting the leftover 4% be the gutter can't overflow by construction.
    justifyContent: 'space-between',
    rowGap: Spacing.three,
  },
  categoryCard: {
    // `PosterGrid` gives the cell its width; the card fills it. The ratio is
    // what keeps all six the same height whatever that width turns out to be.
    width: '100%',
    aspectRatio: 1.7,
    borderRadius: Radius.group,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    padding: Spacing.three,
  },
  categoryLabel: {
    fontSize: 16,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    // Not in a scroll view, so it carries the tab-bar inset itself — without
    // it the "no results" text centres against the screen and sits under the
    // floating bar.
    paddingBottom: BottomTabInset,
  },
  centered: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
