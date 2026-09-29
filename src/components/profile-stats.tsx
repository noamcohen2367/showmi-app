import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from './themed-text';

import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';

/**
 * A number the profile does not know yet.
 *
 * Several of the figures the design asks for have nothing behind them: there
 * is no `follows` table, no "shows in common", no bio. Rather than inventing
 * a schema to fill the card, or quietly dropping the cells and changing the
 * layout, those render as an em dash. It is honest, it keeps the design's
 * shape, and it makes what is missing obvious instead of plausible.
 */
export const UNKNOWN = '—';

export type Stat = {
  label: string;
  /** `undefined` means "not implemented yet" and prints as `UNKNOWN`. */
  value?: number;
  onPress?: () => void;
};

/**
 * The row of counts under a profile's name.
 *
 * One glass panel with the figures divided inside it, rather than three
 * separate cards: they are read as a set — "12 seen, 4 followers" — and
 * three panels would make each look like its own destination even where it
 * does not lead anywhere.
 */
export function ProfileStats({ stats }: { stats: Stat[] }) {
  return (
    <View style={styles.card}>
      {stats.map((stat, index) => (
        <View key={stat.label} style={styles.cellWrap}>
          {/* Absolutely positioned, so it does not take width from the cell.
              In the flow it made every column after the first a hairline
              narrower than the one before, which walked their centres out of
              line with each other. */}
          {index > 0 ? <View style={styles.divider} /> : null}

          <Cell stat={stat} />
        </View>
      ))}
    </View>
  );
}

function Cell({ stat }: { stat: Stat }) {
  const known = stat.value !== undefined;

  const body = (
    <View style={styles.cell}>
      <ThemedText
        style={styles.value}
        // Dimmed when there is no number: an em dash at full strength reads
        // as a value rather than as its absence.
        themeColor={known ? 'text' : 'textMuted'}>
        {known ? stat.value : UNKNOWN}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
        {stat.label}
      </ThemedText>
    </View>
  );

  // Only a cell that leads somewhere becomes a button — and only when it has
  // a number, since there is nothing to open behind a dash.
  if (!stat.onPress || !known) return body;

  return (
    <Pressable
      onPress={stat.onPress}
      accessibilityRole="button"
      accessibilityLabel={`${stat.value} ${stat.label}`}
      style={({ pressed }) => pressed && styles.pressed}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: Colors.glass,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    borderRadius: Radius.container,
    paddingVertical: Spacing.three,
  },
  cellWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  // A hairline between cells, not around them — the panel's own border is
  // what encloses the group.
  divider: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    insetInlineStart: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: Colors.glassBorder,
  },
  cell: {
    alignItems: 'center',
    gap: Spacing.half,
  },
  value: {
    // The display face, which is what it is for: a number meant to be looked
    // at rather than read.
    fontFamily: Fonts.display,
    fontSize: 24,
    lineHeight: 30,
    textAlign: 'center',
  },
  label: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
