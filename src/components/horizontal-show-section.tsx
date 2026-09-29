import { FlatList, StyleSheet, View } from 'react-native';

import { FeaturedShowCard } from './featured-show-card';
import { ShowCard } from './show-card';
import { ThemedText } from './themed-text';

import { Spacing } from '@/constants/theme';
import type { Show } from '@/types/show';

type HorizontalShowSectionProps = {
  title: string;
  shows: Show[];
  /**
   * `compact` is the default poster row. `featured` swaps in the
   * double-width card with its details overlaid on the artwork — meant for
   * one lead row per screen, not for every row, since the whole point is
   * that it outweighs the rows around it.
   */
  variant?: 'compact' | 'featured';
};

/**
 * One Home-screen section: a title followed by a horizontally-scrolling row
 * of `ShowCard`s. Used for "suggested for you" / "new" / "trending" — the 3
 * sections above the categories row and the plain "all shows" list.
 *
 * A `FlatList` (not a `ScrollView` of mapped views) so it only renders the
 * cards actually near the viewport — matters once this is backed by a real,
 * possibly-long API response instead of a handful of mock shows.
 */
export function HorizontalShowSection({ title, shows, variant = 'compact' }: HorizontalShowSectionProps) {
  if (shows.length === 0) return null;

  return (
    <View style={styles.container}>
      {/* No manual RTL mirror here, deliberately.

          React Native already does it. Under a right-to-left layout its
          Fabric ScrollView applies `CGAffineTransformMakeScale(-1, 1)` to
          both the scroll view and its container, and corrects
          `contentOffset.x` and `scrollToOffset` back into logical
          coordinates on the way out — see `RCTScrollViewComponentView.mm`.

          This file used to mirror the list and un-mirror each item, which
          was correct when RTL was never actually on. With it on, that is a
          second flip on top of the platform's: the two cancel and the list
          scrolls the wrong way. Adding one back will do the same again. */}

      <ThemedText type="subtitle" style={styles.title}>
        {title}
      </ThemedText>
      <FlatList
        horizontal
        data={shows}
        keyExtractor={(show) => show.id}
        renderItem={({ item }) =>
          variant === 'featured' ? <FeaturedShowCard show={item} /> : <ShowCard show={item} />
        }
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.listContent}
        showsHorizontalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.three,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    paddingHorizontal: Spacing.four,
  },
  listContent: {
    paddingHorizontal: Spacing.four,
  },
  separator: {
    width: Spacing.three,
  },
});
