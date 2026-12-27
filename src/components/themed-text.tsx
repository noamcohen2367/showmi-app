import { StyleSheet, Text, type TextProps, Platform } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?:
    | 'default'
    | 'title'
    | 'small'
    | 'smallBold'
    | 'subtitle'
    | 'link'
    | 'linkPrimary'
    | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({
  style,
  type = 'default',
  themeColor,
  ...rest
}: ThemedTextProps) {
  const theme = useTheme();

  return (
    <Text
      style={[
        styles.base,
        { color: theme[themeColor ?? 'text'] },
        type === 'default' && styles.default,
        type === 'title' && styles.title,
        type === 'small' && styles.small,
        type === 'smallBold' && styles.smallBold,
        type === 'subtitle' && styles.subtitle,
        type === 'link' && styles.link,
        // `linkPrimary`'s color is theme-dependent, so it can't live in the
        // static `StyleSheet` below (where it was hardcoded as `#3c87f7`) —
        // it has to be read from the theme at render time like every other
        // color in this component. Still placed before `style`, so a caller
        // passing its own `color` keeps overriding it.
        type === 'linkPrimary' && { color: theme.link },
        type === 'code' && styles.code,
        // Web only, and before `style` so a caller's own size still wins.
        // Same sizes as native felt oversized in a phone browser.
        Platform.OS === 'web' && webSizes[type as keyof typeof webSizes],
        style,
      ]}
      {...rest}
    />
  );
}

/* ─────────────────────────────────────────────────────────────────────────
 * A note on weights.
 *
 * Rubik is loaded as three separate files — regular, medium, bold — and
 * each is a distinct `fontFamily` string. That is how custom fonts work in
 * React Native: `fontWeight` does *not* select between loaded faces, and
 * setting it on top of a custom family either does nothing (iOS) or makes
 * the platform synthesise a fake bold (Android). So every style below names
 * the face it wants and none of them sets `fontWeight`.
 * ───────────────────────────────────────────────────────────────────────── */
const styles = StyleSheet.create({
  /* `auto`, and NOT `right`, which is what this said and what made every
     piece of text in the app left-aligned.
     
     React Native mirrors text alignment under a right-to-left layout. From
     `RCTTextAttributes.mm`:
     
       if (_layoutDirection == UIUserInterfaceLayoutDirectionRightToLeft) {
         if (alignment == NSTextAlignmentRight) alignment = NSTextAlignmentLeft;
         else if (alignment == NSTextAlignmentLeft) alignment = NSTextAlignmentRight;
       }
     
     So under `I18nManager.forceRTL` — which `index.js` sets — asking for
     `right` gets you `left`. The swap is the same one that mirrors `left`
     and `right` on layout props, and it catches `textAlign` too.
     
     `auto` maps to `NSTextAlignmentNatural`, and the block above is guarded
     by `_alignment != NSTextAlignmentNatural`, so it is not swapped at all.
     Natural under an RTL layout is right-aligned, which is what this wanted
     in the first place — and it is the honest way to say it: align to the
     start of the text's own direction, whatever that turns out to be.
     
     This is the first entry in the `style` array above, so a caller passing
     its own `textAlign` still overrides it. */
  base: {
    textAlign: 'auto',
    fontFamily: Fonts.body,
  },
  small: {
    fontSize: 16,
    lineHeight: 23,
    fontFamily: Fonts.body,
  },
  smallBold: {
    fontSize: 16,
    lineHeight: 23,
    fontFamily: Fonts.bodyBold,
  },
  default: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: Fonts.body,
  },
  title: {
    fontSize: 34,
    lineHeight: 44,
    fontFamily: Fonts.bodyBold,
  },
  subtitle: {
    fontSize: 24,
    lineHeight: 34,
    fontFamily: Fonts.bodyBold,
  },
  link: {
    fontSize: 14,
    lineHeight: 30,
    fontFamily: Fonts.bodyMedium,
  },
  code: {
    fontFamily: Fonts.mono,
    fontSize: 12,
  },
});

const webSizes = StyleSheet.create({
  small: { fontSize: 14, lineHeight: 20 },
  smallBold: { fontSize: 14, lineHeight: 20 },
  default: { fontSize: 15, lineHeight: 22 },
  title: { fontSize: 28, lineHeight: 36 },
  subtitle: { fontSize: 20, lineHeight: 28 },
});
