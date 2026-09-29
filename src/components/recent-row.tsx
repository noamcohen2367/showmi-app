import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from './themed-text';

import { ForwardChevron } from '@/constants/icons';
import { Colors, Spacing } from '@/constants/theme';
import type { RecentEntry } from '@/data/recent-searches';

/**
 * One row of the recents list.
 *
 * Shared by the search screen's short list and the full history screen, so
 * the two cannot drift into showing the same entry differently — which is
 * exactly what would happen to a row copied into two files.
 *
 * The icon is load-bearing, not decoration: a query row re-runs a search and
 * a show row opens a show, and a list where identical-looking rows do
 * different things is a list you stop trusting.
 */
export function RecentRow({ entry, onPress }: { entry: RecentEntry; onPress: () => void }) {
  const isQuery = entry.kind === 'query';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={isQuery ? `חיפוש: ${entry.text}` : entry.name}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Ionicons
        name={isQuery ? 'time-outline' : 'ticket-outline'}
        size={16}
        color={Colors.textMuted}
      />
      <ThemedText themeColor="textSecondary" numberOfLines={1} style={styles.label}>
        {isQuery ? entry.text : entry.name}
      </ThemedText>
      {/* Only on a show. A query row fills the field in place and goes
          nowhere, so a chevron would promise a screen that never arrives. */}
      {isQuery ? null : (
        <Ionicons name={ForwardChevron} size={16} color={Colors.textMuted} />
      )}
    </Pressable>
  );
}

/** The key for an entry, matching the de-duplication rule in the store. */
export const recentKey = (entry: RecentEntry) =>
  entry.kind === 'query' ? `q:${entry.text}` : `s:${entry.id}`;

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  label: {
    // Takes the space the icons leave, so a long show name truncates rather
    // than pushing them off the row.
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
});
