import { Button, Host, Image } from '@expo/ui/swift-ui';
import { StyleSheet, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useWatchlist } from '@/hooks/use-watchlist';

/** The tap target. 44pt is the smallest Apple considers reliable. */
const HIT = 44;

/**
 * The save control on the featured card — a real SwiftUI button.
 *
 * Native rather than the `Pressable` in `save-button.tsx` (which Metro still
 * resolves for Android and web) so it inherits the platform's own press
 * behaviour, its symbol animation when the bookmark fills, and its haptics.
 * Same reasoning as `segmented-pill.ios.tsx`, and the same `Host` bridge.
 *
 * `Image` carries an explicit `color`: a SwiftUI button with no tint draws
 * its symbol in the system accent, which is blue, and this one sits on
 * artwork where only white is reliable.
 *
 * Used *only* by the featured card, not everywhere `SaveButton` is. A
 * SwiftUI `Host` inside the nested pressables of a list row is a real risk —
 * the row's own press handling and the hosted view's can disagree about who
 * owns a touch — and the featured card is one large surface with a single
 * button on it.
 */
export function NativeSaveButton({ showId, showName }: { showId: string; showName: string }) {
  const { statusOf, toggleSaved } = useWatchlist();
  const saved = statusOf(showId) !== undefined;

  return (
    // The accessibility label lives on the RN wrapper rather than inside the
    // SwiftUI tree, so VoiceOver names the show instead of reading out a row
    // of identical "bookmark" buttons.
    <View
      style={styles.host}
      accessible
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={
        saved ? `הסרת ${showName} מרשימת הצפייה` : `הוספת ${showName} לרשימת הצפייה`
      }>
      <Host style={StyleSheet.absoluteFill} matchContents={false}>
        <Button onPress={() => toggleSaved(showId)}>
          <Image
            systemName={saved ? 'bookmark.fill' : 'bookmark'}
            size={20}
            color={Colors.onImage}
          />
        </Button>
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    width: HIT,
    height: HIT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
