import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, Keyframe } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Colors } from '@/constants/theme';
import { fetchHomeFeed } from '@/data/shows';

const DURATION = 600;

/**
 * The splash stays until the home feed has arrived, so the app opens on
 * content rather than on a spinner — but never longer than this. On a weak
 * connection the home screen's own loading state takes over after it.
 */
const MAX_WAIT_MS = 8000;

/**
 * Resolves when the feed is in, has failed, or the cap is reached. The
 * request is the same shared one `useHomeFeed` reads (`fetchHomeFeed`
 * caches it), so waiting here costs no extra round trip.
 */
function appReady(): Promise<void> {
  const feed = fetchHomeFeed().then(
    () => undefined,
    () => undefined,
  );
  const cap = new Promise<void>((resolve) => setTimeout(resolve, MAX_WAIT_MS));
  return Promise.race([feed, cap]);
}

/**
 * Covers the handover from the native splash screen to the app.
 *
 * The native splash (`expo-splash-screen` in `app.json`) cannot fade — it is
 * shown by the OS and then removed. Without this, the app appears the instant
 * it is hidden, as a cut. This paints the same thing the native splash was
 * painting, hides the real one underneath it, and then fades itself out.
 *
 * That means its background and its icon have to *match `app.json`'s splash
 * config exactly*, or the seam it exists to hide becomes a visible flash of
 * the wrong colour. It used to paint Expo's blue and Expo's logo, from the
 * project template.
 */
export function AnimatedSplashOverlay() {
  const [animate, setAnimate] = useState(false);
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  const splashKeyframe = new Keyframe({
    0: {
      transform: [{ scale: 1 }],
      opacity: 1,
    },
    20: {
      opacity: 1,
    },
    70: {
      opacity: 0,
      easing: Easing.elastic(0.7),
    },
    100: {
      opacity: 0,
      transform: [{ scale: 1 }],
      easing: Easing.elastic(0.7),
    },
  });

  const image = (
    <Image
      style={styles.image}
      // `imageWidth: 120` in `app.json`'s splash config. Keep the two in step.
      source={require('@/assets/images/showmi-splash-white.png')}
      contentFit="contain"
    />
  );

  return animate ? (
    <Animated.View
      entering={splashKeyframe.duration(DURATION).withCallback((finished) => {
        'worklet';
        if (finished) {
          scheduleOnRN(setVisible, false);
        }
      })}
      // It sits above everything at zIndex 1000 until the fade's callback
      // unmounts it. If that callback never fires — an interrupted or
      // skipped animation — the layer would stay, fully transparent, eating
      // every tap in the app. While fading it has nothing to press anyway.
      pointerEvents="none"
      style={styles.splashOverlay}>
      {image}
    </Animated.View>
  ) : (
    <View
      onLayout={() => {
        appReady()
          .then(() => SplashScreen.hideAsync())
          .finally(() => {
            setAnimate(true);
          });
      }}
      style={styles.splashOverlay}>
      {image}
    </View>
  );
}

const styles = StyleSheet.create({
  image: {
    width: 120,
    height: 120,
  },
  splashOverlay: {
    ...StyleSheet.absoluteFill,
    // The app's own background, which is also `app.json`'s splash
    // `backgroundColor` — so the handover is one continuous colour rather
    // than a flash between two.
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
});
