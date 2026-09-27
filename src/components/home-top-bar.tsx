import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { I18nManager, ScrollView, StyleSheet, View } from 'react-native';

import { NativeButton } from './native-button';
import { ThemedText } from './themed-text';

import { Colors, Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { describeDateFilter, type DateFilter } from '@/utils/date-filter';

type HomeTopBarProps = {
  /** Shown in the location pill. Derived from the feed, never hardcoded. */
  locationLabel: string;
  dateFilter: DateFilter;
  categoryFilter: string[];
  onOpenDateFilter: () => void;
  onOpenCategoryFilter: () => void;
  onClearAll: () => void;
};

/**
 * The Home screen's top bar: a location pill and the four filters, on one
 * horizontally-scrolling strip, with a notification button pinned beside it.
 *
 * The four are not four of the same thing:
 *  - "הכל" clears every active filter (it's a reset, not a selection).
 *  - "תאריך" and "קטגוריות" open sheets and show their current selection in
 *    their own label, so an active filter is visible without opening it.
 *  - "רשימת צפייה" navigates — it isn't a filter of this feed at all.
 *
 * Sits *outside* the screen's `FlatList` rather than in its
 * `ListHeaderComponent`, so it stays put while the feed scrolls under it.
 *
 * RTL: the outer row is a plain `flexDirection: 'row'`, which
 * `I18nManager.forceRTL` (see `index.js`) already flips on native and
 * `dir="rtl"` flips on web — so the location pill lands on the *right* and
 * the notification button on the *left*, mirroring the LTR reference rather
 * than copying it literally. Only the scrolling strip needs the explicit
 * mirror trick, for the same reason `HorizontalShowSection` does.
 */
export function HomeTopBar({
  locationLabel,
  dateFilter,
  categoryFilter,
  onOpenDateFilter,
  onOpenCategoryFilter,
  onClearAll,
}: HomeTopBarProps) {
  const theme = useTheme();
  const router = useRouter();

  const dateLabel = describeDateFilter(dateFilter) ?? 'תאריך';
  const categoryLabel =
    categoryFilter.length === 0
      ? 'קטגוריות'
      : categoryFilter.length === 1
        ? categoryFilter[0]
        : `קטגוריות (${categoryFilter.length})`;

  const anyFilterActive =
    dateFilter.kind !== 'none' || categoryFilter.length > 0;

  return (
    <View style={styles.container}>
      {/* The strip and its two edge fades share one box, so the fades sit
          over the scroller and not over the bell beside it. */}
      <View style={styles.stripWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          // Same mirror-the-list-then-mirror-each-item technique as
          // `HorizontalShowSection` — see its comment for why native
          // horizontal scrollers need this and web doesn't.
          style={[
            styles.strip,
            styles.stripPlain,
            I18nManager.isRTL && styles.rtlMirror,
          ]}
          contentContainerStyle={styles.stripContent}
        >
          <Item>
            <View
              style={[
                styles.locationPill,
                { backgroundColor: theme.backgroundSelected },
              ]}
            >
              <Ionicons name="location-sharp" size={16} color={theme.text} />
              <ThemedText style={styles.locationLabel}>
                {locationLabel}
              </ThemedText>
            </View>
          </Item>

          {/* "הכל" reads as selected exactly when nothing else is — that's what
              makes it a reset rather than a fifth filter competing with them. */}
          <Item>
            <FilterChip
              label="הכל"
              selected={!anyFilterActive}
              onPress={onClearAll}
            />
          </Item>

          <Item>
            <FilterChip
              label={dateLabel}
              selected={dateFilter.kind !== 'none'}
              onPress={onOpenDateFilter}
              opensSheet
            />
          </Item>

          <Item>
            <FilterChip
              label="רשימת צפייה"
              selected={false}
              onPress={() => router.push('/favorites')}
            />
          </Item>

          <Item>
            <FilterChip
              label={categoryLabel}
              selected={categoryFilter.length > 0}
              onPress={onOpenCategoryFilter}
              opensSheet
            />
          </Item>
        </ScrollView>

        <EdgeFade edge="start" />
        <EdgeFade edge="end" />
      </View>

      {/* Deliberately carries no unread badge: this app has no notifications
          feature, and a red dot would be fabricated state rather than a
          rendering of something real. Present as the reference's layout
          slot; wire it up when notifications exist. */}
      <NativeButton
        systemImage="bell"
        tintColor={Colors.notice}
        accessibilityLabel="התראות"
        width={BAR_HEIGHT}
        height={BAR_HEIGHT}
        onPress={() => {}}
      />
    </View>
  );
}

/**
 * The soft edge at one end of the filter strip.
 *
 * Chips that run off the side of the screen get cut mid-pill, which reads
 * as a rendering fault rather than as "there is more". Fading them out says
 * the row continues, which is the one thing a horizontal scroller has to
 * communicate and cannot otherwise.
 *
 * Two RTL details, neither of which cancels the other out:
 *
 * `insetInlineStart` and `insetInlineEnd` are logical, so they land on the
 * correct physical sides without being mirrored a second time — unlike
 * `left`/`right`, which `I18nManager` does flip.
 *
 * The gradient's own direction is not logical. `start`/`end` are normalised
 * coordinates in the view's own space and know nothing about writing
 * direction, so which end is opaque has to be decided here. The fade lives
 * outside the mirrored `ScrollView`, so these are plain screen directions.
 */
function EdgeFade({ edge }: { edge: 'start' | 'end' }) {
  // Under RTL the leading edge is the right-hand one, so it is the right
  // that must be opaque.
  const opaqueOnRight = edge === (I18nManager.isRTL ? 'start' : 'end');

  return (
    <LinearGradient
      pointerEvents="none"
      colors={
        opaqueOnRight
          ? ['transparent', Colors.background]
          : [Colors.background, 'transparent']
      }
      start={{ x: 0, y: 0.5 }}
      end={{ x: 1, y: 0.5 }}
      style={[
        styles.fade,
        edge === 'start' ? { insetInlineStart: 0 } : { insetInlineEnd: 0 },
      ]}
    />
  );
}

/**
 * One filter on the strip, as a native button.
 *
 * Selection is carried by tint rather than by a filled background: a glass
 * pill has no solid fill to swap, and colouring the label is what the system
 * itself does for a selected control of this shape.
 *
 * A note on the mirroring. The strip is flipped with `scaleX: -1` so a
 * horizontal `ScrollView` scrolls the right way under RTL, and `Item` flips
 * each child back — so a hosted SwiftUI view here sits under two nested
 * transforms whose product is the identity. That is why it renders and hits
 * correctly rather than backwards; it is worth knowing before anyone
 * "simplifies" either flip away.
 */
function FilterChip({
  label,
  selected,
  onPress,
  opensSheet = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Adds the chevron that marks a control opening something. */
  opensSheet?: boolean;
}) {
  return (
    <NativeButton
      label={label}
      variant="chip"
      {...(opensSheet ? { labelSymbol: 'chevron.down' as const } : {})}
      tintColor={selected ? Colors.primary : Colors.text}
      size="regular"
      height={CHIP_HEIGHT}
      accessibilityState={{ selected }}
      onPress={onPress}
    />
  );
}

/** Un-mirrors one strip item, so its own content isn't drawn backwards. */
function Item({ children }: { children: React.ReactNode }) {
  return (
    <View style={I18nManager.isRTL ? styles.rtlMirror : undefined}>
      {children}
    </View>
  );
}

const BAR_HEIGHT = 44;

/** Chip height. Short of the bar's own, so the pills sit inside it rather
 *  than filling it edge to edge, and tall enough not to clip the roomier
 *  metrics `size="large"` asks for. 36 is where it looked right on device. */
const CHIP_HEIGHT = 36;

/** How far the strip fades out at each end. */
const FADE_WIDTH = 30;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  stripWrap: {
    flex: 1,
  },
  strip: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
  },
  fade: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    // Wide enough to soften a chip's edge, narrow enough not to eat the
    // first one's label.
    width: FADE_WIDTH,
  },
  // No filled track behind the chips any more. Glass reads by refracting
  // what is behind it, and a solid elevated surface underneath gives it
  // nothing to work with — the pills came out muddy rather than glassy.
  stripPlain: {
    backgroundColor: 'transparent',
  },
  stripContent: {
    alignItems: 'center',
    // Tighter than the 16 this was. The chips are pills now rather than
    // bare text, and a pill carries its own edge — so the gap that kept
    // words apart is more space than shapes need.
    gap: Spacing.one,
    paddingHorizontal: Spacing.one,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: BAR_HEIGHT / 2,
  },
  locationLabel: {
    // Bigger and lighter than the chips beside it. The location is not a
    // filter — it is what the whole strip is filtering *within* — and
    // weight was the wrong way to say that, since bold is also how a
    // selected chip announces itself.
    //
    // `Fonts.body` is the regular face by name, not a `fontWeight`: Assistant
    // is loaded as three separate families, and a weight on top of a custom
    // family is either ignored or faked. See `themed-text.tsx`.
    fontSize: 17,
    lineHeight: 22,
    fontFamily: Fonts.body,
  },
  pressed: {
    opacity: 0.7,
  },
  rtlMirror: {
    transform: [{ scaleX: -1 }],
  },
});
