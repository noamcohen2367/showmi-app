import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import { ThemedText } from './themed-text';

import { withAlpha } from '@/constants/gradient-palette';
import { Spacing } from '@/constants/theme';
import type { Promo } from '@/data/shows';
import { useTheme } from '@/hooks/use-theme';

const AUTO_ADVANCE_INTERVAL_MS = 2500;
/**
 * The banner's shape, as width ÷ height. **This is the one number that sets
 * its size.**
 *
 * Only the height is adjustable, and that is not an oversight: the banner is
 * as wide as the screen allows by construction — it measures its own track
 * and a slide is exactly one viewport — so there is no width to scale. A
 * smaller number here makes it taller.
 *
 * 1.6 rather than the 2 it was: a quarter taller, since 2 ÷ 1.25 = 1.6.
 */
const BANNER_ASPECT_RATIO = 1.6;

/**
 * How far the hero card sits in from the screen edges — the same on both,
 * which is the point.
 *
 * This used to be paired with a 20pt sliver of the next card parked past one
 * edge. That sliver was an affordance, but it also made the banner
 * asymmetric: inset on one side, inset plus sliver on the other, so it never
 * looked like it reached either edge properly. The sliver is gone and the
 * card now fills everything between the two insets.
 */
const SIDE_INSET = Spacing.three;

/**
 * Gap between one hero card and the next. Only ever seen mid-swipe now —
 * there is no sliver of the next card parked at the edge for it to separate.
 */
const CARD_GAP = Spacing.one;

/**
 * Corner radius of the hero card. Reads as a corner because the inset above
 * leaves margin outside it to read against.
 *
 * The sliver of the next card that used to hint at swipeability is gone, so
 * that affordance now rests on the dots below and on the auto-advance, which
 * demonstrates the movement within seconds of the screen opening.
 */
const CARD_RADIUS = Spacing.four;

type PromoBannerProps = {
  promos: Promo[];
};

/**
 * The promotional banner at the very top of the Home screen — 3-5 wide
 * images for new shows/deals, one page at a time. Both ways of moving
 * between slides work together, not just one:
 *  - Manual swipe/paging, via `pagingEnabled`.
 *  - Automatic advance every `AUTO_ADVANCE_INTERVAL_MS`, looping back to the
 *    first slide after the last — this just calls the exact same
 *    `scrollToIndex` a manual swipe would land on, so there's no separate
 *    "auto" vs. "manual" state to keep in sync.
 *
 * `activeIndex` is a reanimated shared value, not `useState` — deliberately.
 * This banner lives inside the Home screen's outer `FlatList` header, so it
 * stays mounted (and this timer keeps ticking) for as long as that screen
 * is, including while the promo banner itself has long since been scrolled
 * out of view. A `setState` every `AUTO_ADVANCE_INTERVAL_MS`, forever, for
 * as long as the Home tab is open, means a React re-render on that same
 * cadence, forever, competing with whatever else is happening on the JS
 * thread at that moment — including a scroll gesture in progress anywhere
 * on the page. Driving the dots' highlight off a shared value updates them
 * without going through React's render cycle at all, so this ticking has
 * nothing left to contend with scrolling over.
 *
 * Not wired to navigate anywhere yet — same "next phase" note as
 * `ShowCard`/`ShowListItem`.
 */
export function PromoBanner({ promos }: PromoBannerProps) {
  const theme = useTheme();
  const router = useRouter();
  const captionText = {
    color: theme.onImage,
    textShadowColor: withAlpha(theme.scrim, 0.45),
  };
  const [containerWidth, setContainerWidth] = useState(0);
  const activeIndex = useSharedValue(0);
  const listRef = useRef<FlatList<Promo>>(null);

  useEffect(() => {
    if (promos.length <= 1 || containerWidth === 0) return;

    const id = setInterval(() => {
      const next = (activeIndex.value + 1) % promos.length;
      listRef.current?.scrollToIndex({ index: next, animated: true });
      activeIndex.value = next;
    }, AUTO_ADVANCE_INTERVAL_MS);

    return () => clearInterval(id);
  }, [promos.length, containerWidth, activeIndex]);

  if (promos.length === 0) return null;

  function handleMomentumScrollEnd(
    event: NativeSyntheticEvent<NativeScrollEvent>,
  ) {
    // Fires for *both* a manual swipe finishing and a programmatic
    // `scrollToIndex` finishing — either way this is "where we ended up
    // now", which is exactly what the auto-advance timer above needs next.
    // This one only runs once per swipe/auto-advance (not on a timer), so
    // it doesn't need the same shared-value treatment — it just keeps
    // `activeIndex` in sync either way.
    if (containerWidth === 0) return;
    // Recomputed here rather than read from the `const` below, so this stays
    // correct no matter where in the body that value ends up living. One
    // "page" is the snap interval — a card plus the gap that follows it.
    const pageWidth = containerWidth + CARD_GAP;
    // `.value` on a reanimated SharedValue is an intentionally mutable ref
    // (that's the whole API), not React state; this rule doesn't know the
    // difference from an effect dependency that's actually meant to stay
    // immutable.
    // eslint-disable-next-line react-hooks/immutability
    activeIndex.value = Math.round(
      event.nativeEvent.contentOffset.x / pageWidth,
    );
  }

  // The outer `container`'s `aspectRatio` style (below) computes its own
  // height fine on both platforms, but on web that height doesn't cascade
  // down through `FlatList`'s own internal wrapper `div`s to its children
  // (confirmed: they all measured 0px tall even though `container` itself
  // correctly measured `width / 2`) — `FlatList`/`ScrollView` don't stretch
  // their content to fill an ancestor's *computed* height on web the way
  // Yoga does on native. So the height is computed here instead, once, from
  // the same measured width, and applied explicitly everywhere it's needed
  // (the list itself, each slide, the image) rather than left to cascade.
  // A card is exactly the viewport, so `cardWidth + CARD_GAP` is both the
  // snap interval and what one "page" means to the auto-advance timer below.
  const cardWidth = containerWidth;
  const cardHeight = cardWidth / BANNER_ASPECT_RATIO;
  const snapInterval = cardWidth + CARD_GAP;

  return (
    <View style={styles.container}>
      {/* The inset lives on `container` (outer), but the measurement has to
          happen *inside* it: `onLayout` reports the border box, which would
          include that padding and make every width below `SIDE_INSET * 2`
          too wide. Measuring the inner track instead keeps `cardWidth`,
          `snapInterval` and `getItemLayout` all derived from the same number
          the list actually has to work with — which is what makes
          `scrollToIndex` from the auto-advance land exactly on a card. */}
      <View
        onLayout={(event) => setContainerWidth(event.nativeEvent.layout.width)}
      >
        {containerWidth > 0 && (
          <FlatList
            ref={listRef}
            style={{ height: cardHeight }}
            data={promos}
            keyExtractor={(promo) => promo.id}
            horizontal
            // `snapToInterval` rather than `pagingEnabled`: paging snaps to
            // multiples of the *viewport* width, which is now wider than a
            // card, so every swipe would drift further out of alignment.
            snapToInterval={snapInterval}
            snapToAlignment="start"
            decelerationRate="fast"
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleMomentumScrollEnd}
            getItemLayout={(_, index) => ({
              length: snapInterval,
              offset: snapInterval * index,
              index,
            })}
            ItemSeparatorComponent={() => <View style={styles.cardSeparator} />}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => router.push({ pathname: '/show/[id]', params: { id: item.showId } })}
                accessibilityRole="button"
                accessibilityLabel={[item.category, item.name].filter(Boolean).join(', ')}
                style={({ pressed }) => [
                  { width: cardWidth, height: cardHeight },
                  pressed && styles.pressed,
                ]}>
                <Image
                  source={{ uri: item.imageUrl }}
                  style={styles.image}
                  contentFit="cover"
                  transition={150}
                  // Same reasoning as `ShowCard` — and it matters more here,
                  // since the auto-advance cycles back through these same 4
                  // images every few seconds for as long as the screen is open.
                  cachePolicy="memory-disk"
                  recyclingKey={item.id}
                />
                {/* Name and genre over the photo's foot, the way the
                    "מוצעים עבורך" cards carry theirs — without the bookmark
                    or the date, which the slide has no room to make legible.
                    The scrim is what keeps white text readable over a photo
                    nobody vetted. */}
                <LinearGradient
                  style={styles.scrim}
                  pointerEvents="none"
                  colors={[
                    withAlpha(theme.scrim, 0),
                    withAlpha(theme.scrim, 0.35),
                    withAlpha(theme.scrim, 0.8),
                  ]}
                  locations={[0, 0.5, 1]}
                />
                <View style={styles.caption} pointerEvents="none">
                  {item.category ? (
                    <ThemedText
                      type="small"
                      style={[styles.captionLine, styles.captionGenre, captionText]}
                      numberOfLines={1}>
                      {item.category}
                    </ThemedText>
                  ) : null}
                  <ThemedText
                    type="smallBold"
                    style={[styles.captionLine, styles.captionName, captionText]}
                    numberOfLines={2}>
                    {item.name}
                  </ThemedText>
                </View>
              </Pressable>
            )}
          />
        )}
      </View>

      <View style={styles.dots} pointerEvents="none">
        {promos.map((promo, index) => (
          <PromoDot key={promo.id} index={index} activeIndex={activeIndex} />
        ))}
      </View>
    </View>
  );
}

type PromoDotProps = {
  index: number;
  activeIndex: ReturnType<typeof useSharedValue<number>>;
};

/** One dot indicator; its color is computed directly from the shared value, no `useState` involved. */
function PromoDot({ index, activeIndex }: PromoDotProps) {
  const theme = useTheme();
  const animatedStyle = useAnimatedStyle(() => ({
    backgroundColor:
      activeIndex.value === index ? theme.primary : theme.backgroundElement,
  }));
  return <Animated.View style={[styles.dot, animatedStyle]} />;
}

const styles = StyleSheet.create({
  container: {
    // No `aspectRatio`: the dots sit *below* the card rather than floating
    // over it, so the container has to size to its content instead of
    // dictating a fixed shape to it.
    gap: Spacing.two,
    paddingHorizontal: SIDE_INSET,
  },
  image: {
    flex: 1,
    borderRadius: CARD_RADIUS,
  },
  pressed: {
    opacity: 0.85,
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    borderRadius: CARD_RADIUS,
  },
  caption: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: Spacing.three,
    gap: 2,
  },
  captionLine: {
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  captionGenre: {
    opacity: 0.85,
  },
  captionName: {
    fontSize: 20,
    lineHeight: 26,
  },
  cardSeparator: {
    width: CARD_GAP,
  },
  dots: {
    alignSelf: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
