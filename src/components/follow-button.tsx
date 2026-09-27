import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from './themed-text';

import { Colors, Radius, Spacing } from '@/constants/theme';
import { follow, isFollowing, unfollow } from '@/data/follows';
import { useAuth } from '@/hooks/use-auth';
import { committed, undone } from '@/utils/haptics';

type State =
  | { phase: 'loading' }
  | { phase: 'ready'; following: boolean }
  /** The check failed; the button hides rather than guessing which way round. */
  | { phase: 'failed' };

/**
 * Follow or unfollow somebody.
 *
 * Renders nothing at all when there is nobody signed in, when it is pointed
 * at the signed-in user themselves, or when it could not find out the
 * current state. A follow button that does not know whether you already
 * follow someone is worse than no button: it will say the wrong word, and
 * the user will believe it.
 */
export function FollowButton({
  userId,
  onChange,
}: {
  /** Who to follow. */
  userId: string;
  /** Called after a successful change, so counts elsewhere can catch up. */
  onChange?: () => void;
}) {
  const { user } = useAuth();
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [busy, setBusy] = useState(false);

  const me = user?.id ?? null;
  const isSelf = me === userId;

  useEffect(() => {
    if (!me || isSelf) return;
    let cancelled = false;

    (async () => {
      setState({ phase: 'loading' });
      try {
        const following = await isFollowing(me, userId);
        if (!cancelled) setState({ phase: 'ready', following });
      } catch {
        if (!cancelled) setState({ phase: 'failed' });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [me, userId, isSelf]);

  if (!me || isSelf || state.phase !== 'ready') return null;

  const following = state.following;

  async function toggle() {
    if (busy || !me) return;
    setBusy(true);
    // Optimistic, and rolled back below if the write fails — the same rule
    // the watchlist follows. A button that flips and then silently flips
    // back is how a user ends up believing they follow somebody they do not.
    setState({ phase: 'ready', following: !following });
    try {
      if (following) {
        await unfollow(me, userId);
        undone();
      } else {
        await follow(me, userId);
        committed();
      }
      onChange?.();
    } catch {
      setState({ phase: 'ready', following });
      Alert.alert(
        following ? 'לא הצלחנו להסיר מעקב' : 'לא הצלחנו לעקוב',
        'בדקו את החיבור ונסו שוב.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable
      onPress={() => void toggle()}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ selected: following, disabled: busy }}
      style={({ pressed }) => [
        styles.button,
        following ? styles.following : styles.notFollowing,
        pressed && styles.pressed,
      ]}>
      <ThemedText type="smallBold" themeColor={following ? 'text' : 'onPrimary'}>
        {following ? 'עוקב' : 'לעקוב'}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'center',
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.two,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  notFollowing: {
    backgroundColor: Colors.primaryButton,
    borderColor: Colors.primaryButton,
  },
  // Already-following is the quieter of the two: it is a state, not an
  // invitation, and the action it offers is one most taps do not mean.
  following: {
    backgroundColor: 'transparent',
    borderColor: Colors.glassBorder,
  },
  pressed: {
    opacity: 0.7,
  },
});
