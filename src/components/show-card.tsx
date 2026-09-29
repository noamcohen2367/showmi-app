import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ShowPoster } from './show-poster';
import { ThemedText } from './themed-text';

import { Spacing } from '@/constants/theme';
import type { Show } from '@/types/show';
import { formatShowtime, nextUpcomingShowtime } from '@/utils/date';

export const SHOW_CARD_WIDTH = 148;

type ShowCardProps = {
  show: Show;
  /**
   * How wide the card should be.
   *
   * A fixed `SHOW_CARD_WIDTH` in a carousel, where the cards are a row of
   * equal objects scrolling past. `'100%'` in the all-shows list, where the
   * row decides and the card fills it.
   */
  width?: number | '100%';
  /**
   * The artwork's shape.
   *
   * `poster` is the 2:3 theatres publish at — right for a row of cards read
   * as a shelf. `wide` is the 16:9 a film gets in a library: one per row,
   * the whole width, which reads as a list of things to watch rather than a
   * grid to scan. The poster is cropped to fill it, since a 2:3 image has
   * no 16:9 version.
   */
  shape?: 'poster' | 'wide';
};

/**
 * Compact poster card, used both in the Home screen's carousels and in its
 * two-column all-shows grid below them.
 *
 * The grid used to be full-width rows carrying a thumbnail, the venue and
 * the next date. That is a lot of detail for a surface whose job is
 * browsing, and it made the bottom of the screen look like a different app
 * from the carousels above it. One card at two widths is the whole change.
 */
export function ShowCard({ show, width = SHOW_CARD_WIDTH, shape = 'poster' }: ShowCardProps) {
  const router = useRouter();
  const next = nextUpcomingShowtime(show.showtimes);

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/show/[id]', params: { id: show.id } })}
      style={({ pressed }) => [styles.container, { width }, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={show.name}>
      {/* `ShowPoster`, not a bare `<Image>`: it owns the caching props and
          the placeholder a failed or missing URL falls back to. The card's
          name is right below, so the fallback doesn't repeat it. */}
      <ShowPoster
        show={show}
        style={[styles.image, shape === 'wide' && styles.imageWide]}
        showFallbackLabel={false}
      />
      <View style={styles.text}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {show.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {show.theater.name}
        </ThemedText>
        {next && (
          <ThemedText type="small" themeColor="primary" numberOfLines={1} style={styles.nextDate}>
            {formatShowtime(next.startsAt)}
          </ThemedText>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.one,
  },
  pressed: {
    opacity: 0.7,
  },
  image: {
    // Follows the card rather than pinning its own width, so the same
    // component works at carousel width and at full row width.
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: Spacing.three,
  },
  imageWide: {
    aspectRatio: 16 / 9,
  },
  text: {
    gap: 2,
  },
  nextDate: {
    fontSize: 12,
  },
});
