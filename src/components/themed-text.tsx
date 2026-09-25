import { StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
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
        style,
      ]}
      {...rest}
    />
  );
}

/* ─────────────────────────────────────────────────────────────────────────
 * A note on weights.
 *
 * Assistant is loaded as three separate files — regular, medium, bold — and
 * each is a distinct `fontFamily` string. That is how custom fonts work in
 * React Native: `fontWeight` does *not* select between loaded faces, and
 * setting it on top of a custom family either does nothing (iOS) or makes
 * the platform synthesise a fake bold (Android). So every style below names
 * the face it wants and none of them sets `fontWeight`.
 *
 * Secular One ships one weight only, which is the whole point of it — it is
 * a display face, used where something is looked at rather than read.
 * ───────────────────────────────────────────────────────────────────────── */
const styles = StyleSheet.create({
  // The whole app is Hebrew/RTL (see `index.js`/`src/app/+html.tsx`) — text
  // should default to right-aligned rather than RN's own default ('left'),
  // which doesn't follow `I18nManager`'s forced RTL on its own. This is the
  // first entry in the `style` array above, so any caller passing its own
  // `style={{ textAlign: ... }}` (e.g. an intentionally centered empty
  // state) still overrides it normally.
  base: {
    textAlign: 'right',
    fontFamily: Fonts.body,
  },
  small: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts.body,
  },
  smallBold: {
    fontSize: 14,
    lineHeight: 20,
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
    fontFamily: Fonts.display,
  },
  subtitle: {
    fontSize: 24,
    lineHeight: 34,
    fontFamily: Fonts.display,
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
