import { LinearGradient } from 'expo-linear-gradient';
import { Image, type ImageStyle } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp } from 'react-native';

import { FigureIcon } from './figure-icon';
import { ThemedText } from './themed-text';

import { Colors, posterTint, Spacing } from '@/constants/theme';
import type { Show } from '@/types/show';

type ShowPosterProps = {
  show: Show;
  /** Which of the show's images to draw. Defaults to the hero image. */
  index?: number;
  style?: StyleProp<ImageStyle>;
  /** Blurs the poster, for the detail screen's background layer. */
  blurRadius?: number;
  /** Hides the fallback's caption where the show's name is already on screen. */
  showFallbackLabel?: boolean;
};

/**
 * A show's poster, with one guarantee: it never renders as an empty dark box.
 *
 * Every surface in the app used to mount a bare `<Image>` with the same four
 * props. That worked until a URL failed — and several do: one theater's CDN
 * returns 403 to anything without a `Referer`, and a handful of images are
 * served over plain `http://`, which iOS blocks outright. expo-image draws
 * nothing in that case, so what the user actually saw was whatever sat
 * behind or over the image: the featured card's scrim, or the detail
 * screen's background — black.
 *
 * Centralising it here means the fallback exists once rather than five times,
 * and a show with no images at all is no longer a special case.
 */
export function ShowPoster({
  show,
  index = 0,
  style,
  blurRadius,
  showFallbackLabel = true,
}: ShowPosterProps) {
  const uri = show.images[index];
  const [failed, setFailed] = useState(false);

  // Reset when the component is recycled onto a different show, or the same
  // show's failure would be inherited by whoever lands in this row next.
  const [lastUri, setLastUri] = useState(uri);
  if (uri !== lastUri) {
    setLastUri(uri);
    setFailed(false);
  }

  if (!uri || failed) {
    /* The fallback used to be one flat grey rectangle with the name in it.
       In a three-column grid that is what a broken app looks like — a row of
       identical empty cards reads as a failure to load rather than as a set
       of real shows whose theatres published no artwork.

       So it is a poster instead: a tint of its own, deterministic from the
       show's id (see `posterTint`), with the logo's figure on it. It does
       not pretend to be the real artwork, but it does look like something
       that was meant to be there. */
    const [from, to] = posterTint(show.id);

    return (
      <View style={[styles.fallback, style]}>
        <LinearGradient
          colors={[from, to]}
          style={StyleSheet.absoluteFill}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        />
        {/* Dimmed: it is a watermark behind the title, not a subject. At full
            strength it competes with the one thing the card has to say. */}
        <View style={styles.mark}>
          <FigureIcon size={48} color={Colors.onImage} />
        </View>
        {showFallbackLabel ? (
          <ThemedText
            themeColor="onImage"
            numberOfLines={3}
            style={styles.fallbackLabel}>
            {show.name}
          </ThemedText>
        ) : null}
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={style}
      contentFit="cover"
      transition={150}
      // expo-image defaults to `cachePolicy="disk"`; without the memory half,
      // a poster scrolled out of the window and back in is re-decoded every
      // time, on the scroll path.
      cachePolicy="memory-disk"
      // FlatList recycles cells; without this a recycled view keeps showing
      // the previous show's poster until the new one decodes.
      recyclingKey={`${show.id}:${index}`}
      blurRadius={blurRadius}
      accessibilityLabel={show.name}
      onError={() => setFailed(true)}
    />
  );
}

const styles = StyleSheet.create({
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    // The gradient is an absolutely-filled child, so it has to be clipped to
    // whatever radius the caller's `style` sets.
    overflow: 'hidden',
  },
  mark: {
    opacity: 0.35,
  },
  fallbackLabel: {
    textAlign: 'center',
  },
});
