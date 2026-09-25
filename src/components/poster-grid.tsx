import { Children, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';

/**
 * A fixed-column grid of poster cards.
 *
 * A layout primitive and nothing else — it decides widths, and the caller
 * decides what a cell contains. That is deliberate: the profile grid and the
 * watchlist grid hold different cards at different column counts, and the
 * thing worth sharing between them is the arithmetic, not the card.
 *
 * The arithmetic is the part that keeps being got wrong. Percentage widths
 * with `justifyContent: 'space-between'` — what this replaces, copied
 * between three screens — only work at exactly two columns and only with no
 * gap at all: the moment a `columnGap` is added, the percentages plus the
 * gaps exceed 100% and the last cell of every row wraps onto a line of its
 * own. Percentages cannot be made to account for a gap measured in pixels,
 * so this measures the row instead and hands each cell a real width.
 *
 * The cost is that nothing renders until the first layout pass has run —
 * one frame, and the alternative is a visible reflow from wrong widths to
 * right ones.
 */
export function PosterGrid({
  columns = 3,
  gap = Spacing.two,
  children,
}: {
  columns?: number;
  gap?: number;
  children: ReactNode;
}) {
  const [width, setWidth] = useState<number | null>(null);

  const cells = Children.toArray(children);

  // Floored, so rounding can never push a row's total past the container and
  // wrap the last cell. The leftover sub-pixel goes unused at the trailing
  // edge, where it is invisible.
  const cellWidth = width === null ? null : Math.floor((width - gap * (columns - 1)) / columns);

  return (
    <View
      style={[styles.grid, { gap }]}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        // Guarded: `onLayout` fires on every re-layout, and setting the same
        // width back would re-render the whole grid on each one.
        setWidth((current) => (current === next ? current : next));
      }}>
      {cellWidth === null
        ? null
        : cells.map((cell, index) => (
            // The wrapper carries the width, so the caller's card can stay
            // agnostic about how many columns it happens to be in today. A
            // fixed width rather than a flex share also means a final row
            // holding one card leaves it card-sized instead of stretching it
            // across the screen.
            <View key={index} style={{ width: cellWidth }}>
              {cell}
            </View>
          ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    // Left-packed, so a last row of one card sits under the first column
    // rather than centring itself or spreading across the row.
    justifyContent: 'flex-start',
  },
});
