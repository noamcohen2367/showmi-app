import {
  Assistant_400Regular,
  Assistant_500Medium,
  Assistant_700Bold,
} from '@expo-google-fonts/assistant';
import { SecularOne_400Regular } from '@expo-google-fonts/secular-one';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedGradientBackground } from '@/components/animated-gradient-background';
import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { AuthProvider } from '@/hooks/use-auth';
import { ProfileProvider } from '@/hooks/use-profile';
import { WatchlistProvider } from '@/hooks/use-watchlist';

SplashScreen.preventAutoHideAsync();

/**
 * React Navigation's own theme, used by anything it draws itself rather than
 * this app drawing it — a stack header, a modal's card.
 *
 * Built from `DarkTheme` unconditionally: the app has one palette now, so
 * there is no `useColorScheme` here to pick between two. Its
 * `colors.background` is overridden to transparent because it is applied to
 * the *navigator's own* root container — a layer above every screen but
 * still above the gradient, which would otherwise be painted over. Everything
 * else about the stock theme is left alone.
 */
const navigationTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: 'transparent' },
};

/**
 * Root layout for the whole app.
 *
 * This only owns the top-level `Stack` (so screens like the show-detail page
 * can be pushed on top of the tabs), the fonts, and app-wide theming/splash.
 * The actual bottom-tab navigation lives one level down, in the `(tabs)`
 * route group, so it can be swapped per platform without touching this
 * file — see `src/app/(tabs)/_layout.tsx`.
 *
 * `AnimatedGradientBackground` is mounted here, behind the `Stack`, which is
 * what every pushed screen — the show page, settings, follows — renders
 * over. For it to show through, each screen needs a transparent root
 * container of its own, and the `Stack`'s `contentStyle` has to be
 * transparent too.
 *
 * It does **not** reach the four tab screens, and each of those mounts its
 * own. `react-native-screens`' native tabs host paints its container with
 * `UIColor.systemBackgroundColor`, opaque black under a dark appearance, and
 * `NativeTabs` gives no way to override it — so this instance sits behind
 * that host and is invisible there. This comment used to say the opposite,
 * that it must never be mounted per screen; that was true of the intent and
 * false of what the tabs actually do.
 */
export default function RootLayout() {
  // Loaded here rather than per-screen so a font is fetched once for the
  // app's lifetime. The four faces are exactly what `Fonts` in `theme.ts`
  // names; adding a weight there means adding it here.
  const [fontsLoaded] = useFonts({
    SecularOne_400Regular,
    Assistant_400Regular,
    Assistant_500Medium,
    Assistant_700Bold,
  });

  // The splash stays up until they are ready. Rendering without them means
  // every screen lays out in the system font and then reflows — visible as a
  // jump, and worse in Hebrew, where the system fallback has quite different
  // metrics from Assistant.
  if (!fontsLoaded) return null;

  return (
    // `GestureHandlerRootView` has to be the outermost view for any
    // react-native-gesture-handler gesture to receive touches at all — on
    // Android a gesture outside it silently never fires (the watchlist's
    // swipe-to-mark-seen being the first one in this app). It needs
    // `flex: 1`, or everything inside it collapses to zero height.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={navigationTheme}>
        {/* Outside `WatchlistProvider`, not beside it: the watchlist has to
            know whose rows to load before it loads any, so the session must
            already be resolved by the time it mounts. */}
        <AuthProvider>
          {/* Inside `AuthProvider` because it reads the signed-in user's own
              row, and above the Stack because it also decides whether that
              user is sent to finish signing up before they see anything. */}
          <ProfileProvider>
            {/* Above the Stack so the watchlist is shared by every screen that
                reads it — the Home filter bar and the watchlist screen —
                rather than each holding its own copy. */}
            <WatchlistProvider>
              <AnimatedGradientBackground />
              <AnimatedSplashOverlay />
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }} />
            </WatchlistProvider>
          </ProfileProvider>
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
