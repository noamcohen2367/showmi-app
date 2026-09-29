import { I18nManager, Platform, StyleSheet, Text, View } from 'react-native';

/**
 * TEMPORARY. Shows what `I18nManager` actually reports at runtime.
 *
 * Added because the RTL work looked correct in the source and was not
 * happening on the device, and the difference between "the styles are
 * wrong" and "the flag is false" is not visible from here — every logical
 * property and every mirrored layout silently falls back to left-to-right
 * when `isRTL` is false, which is exactly what a missing flag looks like.
 *
 * Renders only in development. `__DEV__` is inlined by Metro, so this whole
 * component is dropped from a release bundle rather than merely hidden.
 *
 * DELETE THIS once the flag reads true on device. It is a probe, not a
 * feature.
 *
 * Deliberately styled with no theme tokens, no `ThemedText`, and
 * `textAlign: 'left'` written out: it has to be readable even if the thing
 * it is diagnosing is broken, so it must not depend on any of it.
 */
export function RtlDebug() {
  if (!__DEV__) return null;

  const constants = I18nManager.getConstants();

  return (
    <View style={styles.box} pointerEvents="none">
      <Text style={styles.text}>{`isRTL: ${I18nManager.isRTL}`}</Text>
      <Text style={styles.text}>{`doLeftAndRightSwapInRTL: ${constants.doLeftAndRightSwapInRTL}`}</Text>
      <Text style={styles.text}>{`localeIdentifier: ${constants.localeIdentifier ?? '—'}`}</Text>
      <Text style={styles.text}>{`platform: ${Platform.OS} ${Platform.Version}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    // `top`/`left` and not the logical pair, on purpose: this must sit in a
    // known physical corner whichever way the layout is resolving.
    top: 56,
    left: 8,
    zIndex: 9999,
    backgroundColor: 'rgba(0,0,0,0.85)',
    borderWidth: 1,
    borderColor: '#FFD166',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  text: {
    color: '#FFD166',
    fontSize: 11,
    textAlign: 'left',
    writingDirection: 'ltr',
  },
});
