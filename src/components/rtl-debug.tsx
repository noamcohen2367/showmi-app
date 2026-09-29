import { useState } from 'react';
import { I18nManager, Platform, StyleSheet, Text, View } from 'react-native';

/**
 * TEMPORARY. What the layout engine is actually doing, where it is mounted.
 *
 * `I18nManager.isRTL` is a single global, so printing it twice proves
 * nothing. What is in question is whether a *subtree* lays out
 * right-to-left, and the only honest way to know that is to lay something
 * out and look at where it landed — so this renders two boxes in a row and
 * reads back their measured x positions.
 *
 * If the first child ends up further right than the second, Yoga resolved
 * that row as RTL. That is a measurement, not a flag.
 *
 * Mounted twice on purpose: once at the root, beside the navigator, and
 * once *inside* a screen. If the two disagree, something between them is
 * overriding the direction, and the pair says so directly.
 *
 * Renders only in development; `__DEV__` is inlined by Metro, so this is
 * dropped from a release bundle rather than merely hidden.
 *
 * DELETE once the question is settled. It is a probe, not a feature.
 *
 * Uses no theme tokens, no `ThemedText`, and hardcodes its own colours: it
 * has to stay readable when the thing it is diagnosing is broken.
 */
export function RtlDebug({ label, style }: { label: string; style?: object }) {
  if (!__DEV__) return null;
  return <Probe label={label} style={style} />;
}

function Probe({ label, style }: { label: string; style?: object }) {
  const [measured, setMeasured] = useState<{ first?: number; second?: number }>({});

  const constants = I18nManager.getConstants();

  // Both x values known, and the first sits further right: the row ran
  // right-to-left. Undefined until both have laid out.
  const rowDirection =
    measured.first === undefined || measured.second === undefined
      ? '…'
      : measured.first > measured.second
        ? 'RTL'
        : 'LTR';

  return (
    <View style={[styles.box, style]} pointerEvents="none">
      <Text style={styles.title}>{label}</Text>
      <Text style={styles.text}>{`isRTL: ${I18nManager.isRTL}`}</Text>
      <Text style={styles.text}>{`swapLR: ${constants.doLeftAndRightSwapInRTL}`}</Text>
      <Text style={styles.text}>{`locale: ${constants.localeIdentifier ?? '—'}`}</Text>
      <Text style={styles.text}>{`measured row: ${rowDirection}`}</Text>
      <Text style={styles.text}>{`platform: ${Platform.OS} ${Platform.Version}`}</Text>

      {/* The measurement itself. A plain `flexDirection: 'row'` — the thing
          under test — with two children whose positions are read back. */}
      <View style={styles.row}>
        {/* The x is read *out of the event* before `setMeasured` is called,
            not inside the updater. React recycles a synthetic event as soon
            as the handler returns, and an updater function runs later — so
            reaching into `e.nativeEvent` from in there finds it already
            nulled. That is what crashed the first version of this probe. */}
        <View
          style={[styles.cell, styles.first]}
          onLayout={(event) => {
            const { x } = event.nativeEvent.layout;
            setMeasured((m) => (m.first === x ? m : { ...m, first: x }));
          }}
        />
        <View
          style={[styles.cell, styles.second]}
          onLayout={(event) => {
            const { x } = event.nativeEvent.layout;
            setMeasured((m) => (m.second === x ? m : { ...m, second: x }));
          }}
        />
      </View>
      <Text style={styles.text}>{`  1st x=${measured.first ?? '?'}  2nd x=${measured.second ?? '?'}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    zIndex: 9999,
    backgroundColor: 'rgba(0,0,0,0.9)',
    borderWidth: 1,
    borderColor: '#FFD166',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'left',
    writingDirection: 'ltr',
    marginBottom: 2,
  },
  text: {
    color: '#FFD166',
    fontSize: 10,
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  row: {
    flexDirection: 'row',
    marginTop: 3,
    marginBottom: 2,
  },
  cell: {
    width: 18,
    height: 6,
  },
  // Distinct colours so the strip is readable on sight as well as by number:
  // red first, green second. Red on the right means RTL.
  first: { backgroundColor: '#FF5A5A' },
  second: { backgroundColor: '#5AFF8F' },
});
