import { useRouter } from 'expo-router';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { PressableScale } from './pressable-scale';
import { SaveButton } from './save-button';
import { ShowPoster } from './show-poster';
import { ThemedText } from './themed-text';

import { Spacing } from '@/constants/theme';
import type { Show } from '@/types/show';
import { formatShowtime, formatShowtimeCompact, nextUpcomingShowtime } from '@/utils/date';

type ShowListItemProps = {
  show: Show;
  /**
   * Called just before navigating, for a caller that needs to know the row
   * was opened — the search screen, which records it in recents.
   *
   * A callback rather than the row recording it itself: this same row is
   * also the Home screen's "all shows" list and the watchlist's, and putting
   * the recording inside would quietly turn "recent searches" into "every
   * show you have ever tapped anywhere".
   */
  onOpen?: () => void;
};

/**
 * Full-width row used for the plain "all shows" list at the bottom of the
 * Home screen (as opposed to `ShowCard`, the compact poster used in the
 * horizontal carousels above it).
 */
export function ShowListItem({ show, onOpen }: ShowListItemProps) {
  const router = useRouter();
  const next = nextUpcomingShowtime(show.showtimes);
  // Web only: on a narrow phone (or a 130% zoom) the text column was left
  // with ~90px and the date's time was cut off. Native is untouched.
  const { width } = useWindowDimensions();
  const narrow = Platform.OS === 'web' && width <= 360;

  return (
    <PressableScale
      onPress={() => {
        onOpen?.();
        router.push({ pathname: '/show/[id]', params: { id: show.id } });
      }}
      style={[styles.container, narrow && styles.containerNarrow]}
      accessibilityRole="button"
      accessibilityLabel={show.name}
    >
      {/* The row prints the name immediately to its side, so the fallback
          doesn't repeat it — see `ShowPoster`. */}
      <ShowPoster show={show} style={[styles.image, narrow && styles.imageNarrow]} showFallbackLabel={false} />
      <View style={styles.text}>
        <ThemedText type="smallBold" numberOfLines={narrow ? 2 : 1}>
          {show.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {show.theater.name}, {show.theater.city}
        </ThemedText>
        {next && (
          <ThemedText type="small" themeColor="primary" numberOfLines={1}>
            {narrow ? formatShowtimeCompact(next.startsAt) : formatShowtime(next.startsAt)}
          </ThemedText>
        )}
      </View>

      {/* Its own pressable inside the row's: tapping the bookmark saves
          without also opening the show. Nesting works because the inner one
          handles the touch and doesn't propagate it. */}
      <View style={styles.save}>
        <SaveButton showId={show.id} showName={show.name} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: 15,
  },
  containerNarrow: {
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
  },
  save: {
    // The bookmark sits at the row's end, which under RTL is the left edge,
    // and was flush against it. `paddingInlineEnd` rather than
    // `paddingLeft`: the logical property lands on the correct side without
    // being mirrored a second time.
    paddingInlineEnd: Spacing.two,
  },
  image: {
    width: 72,
    aspectRatio: 3 / 4,
    borderRadius: Spacing.two,
  },
  imageNarrow: {
    width: 56,
  },
  text: {
    flex: 1,
    gap: 2,
  },
});
