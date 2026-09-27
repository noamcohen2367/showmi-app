import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PersonRow } from '@/components/person-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Colors, MaxContentWidth, Spacing } from '@/constants/theme';
import { fetchFollowList } from '@/data/follows';
import type { PublicProfile } from '@/data/profile';
import { NativeButton } from '@/components/native-button';

type Direction = 'followers' | 'following';

type State =
  | { phase: 'loading' }
  | { phase: 'ready'; people: PublicProfile[]; hidden: number }
  | { phase: 'failed' };

const TITLES: Record<Direction, string> = {
  followers: 'עוקבים',
  following: 'נעקבים',
};

/**
 * Who follows somebody, or who they follow.
 *
 * One screen for both directions rather than two, because they differ only
 * in which column of `follows` is matched — and two files would be two
 * chances for one of them to grow a feature the other lacks.
 *
 * Takes a user id rather than a username. It is opened from a profile that
 * already knows the id, and the alternative would be a second lookup to turn
 * a name back into the thing the follow table is actually keyed by.
 */
export default function FollowsScreen() {
  const router = useRouter();
  const { userId, direction, name } = useLocalSearchParams<{
    userId: string;
    direction: Direction;
    /** Whose list this is, for the heading. Optional. */
    name?: string;
  }>();

  const [state, setState] = useState<State>({ phase: 'loading' });

  useEffect(() => {
    if (!userId || !direction) return;
    let cancelled = false;

    (async () => {
      setState({ phase: 'loading' });
      try {
        const { people, hidden } = await fetchFollowList(userId, direction);
        if (!cancelled) setState({ phase: 'ready', people, hidden });
      } catch {
        if (!cancelled) setState({ phase: 'failed' });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, direction]);

  const title = TITLES[direction] ?? 'אנשים';

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <NativeButton
            systemImage="chevron.forward"
            accessibilityLabel="חזרה"
            width={40}
            height={40}
            onPress={() => router.back()}
          />
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ThemedText type="title">{title}</ThemedText>
          {name ? (
            <ThemedText type="small" themeColor="textSecondary">
              {direction === 'followers' ? `עוקבים אחרי ${name}` : `${name} עוקב אחרי`}
            </ThemedText>
          ) : null}

          {state.phase === 'loading' ? (
            <ActivityIndicator color={Colors.primary} style={styles.spinner} />
          ) : state.phase === 'failed' ? (
            <ThemedText type="small" themeColor="textSecondary">
              לא הצלחנו לטעון. בדקו את החיבור ונסו שוב.
            </ThemedText>
          ) : (
            <>
              {state.people.map((person) => (
                <PersonRow key={person.id} person={person} />
              ))}

              {state.people.length === 0 && state.hidden === 0 ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {direction === 'followers' ? 'אין עדיין עוקבים.' : 'עדיין לא עוקב אחרי אף אחד.'}
                </ThemedText>
              ) : null}

              {/* The count on the profile is of rows in the follow table;
                  this list can only name the people whose profile is open.
                  Saying so is what stops the gap reading as lost data — and
                  the people it cannot name are precisely the ones who asked
                  not to be listed. */}
              {state.hidden > 0 ? (
                <View style={styles.note}>
                  <Ionicons name="lock-closed-outline" size={14} color={Colors.textMuted} />
                  <ThemedText type="small" themeColor="textMuted" style={styles.noteText}>
                    {state.hidden === 1
                      ? 'עוד אדם אחד, עם פרופיל סגור, לא מוצג כאן.'
                      : `עוד ${state.hidden} אנשים, עם פרופיל סגור, לא מוצגים כאן.`}
                  </ThemedText>
                </View>
              ) : null}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // Transparent so the app-wide gradient behind every screen shows through.
    backgroundColor: 'transparent',
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
  },
  header: {
    // Leading edge under RTL, which is where a back control belongs.
    alignItems: 'flex-start',
    paddingTop: Spacing.two,
  },
  content: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
  },
  spinner: {
    marginTop: Spacing.four,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.three,
  },
  noteText: {
    flex: 1,
  },
});
