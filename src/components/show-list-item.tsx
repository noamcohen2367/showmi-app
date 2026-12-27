import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PressableScale } from './pressable-scale';
import { SaveButton } from './save-button';
import { ShowPoster } from './show-poster';
import { ThemedText } from './themed-text';

import { Spacing } from '@/constants/theme';
import type { Show } from '@/types/show';
import { formatShowtime, nextUpcomingShowtime } from '@/utils/date';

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

  return (
    <PressableScale
      onPress={() => {
        onOpen?.();
        router.push({ pathname: '/show/[id]', params: { id: show.id } });
      }}
      style={styles.container}
      accessibilityRole="button"
      accessibilityLabel={show.name}
    >
      {/* The row prints the name immediately to its side, so the fallback
          doesn't repeat it — see `ShowPoster`. */}
      <ShowPoster show={show} style={styles.image} showFallbackLabel={false} />
      <View style={styles.text}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {show.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {show.theater.name}, {show.theater.city}
        </ThemedText>
        {next && (
          <ThemedText type="small" themeColor="primary" numberOfLines={1}>
            {formatShowtime(next.startsAt)}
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
  text: {
    flex: 1,
    gap: 2,
  },
});
