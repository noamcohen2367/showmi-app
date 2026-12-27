import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/pressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { RecentRow, recentKey } from '@/components/recent-row';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BackChevron } from '@/constants/icons';
import { Colors, MaxContentWidth, Spacing } from '@/constants/theme';
import { useRecentSearches } from '@/hooks/use-recent-searches';

/**
 * Everything in the recents list, not just the five the search screen shows.
 *
 * A screen rather than an expanding section, because the two lists are read
 * for different reasons: the short one is "the thing I was just doing", and
 * this is "find what I looked at last week". Growing the first into the
 * second would push the category grid off the screen to serve a rarer need.
 */
export default function SearchHistoryScreen() {
  const router = useRouter();
  const { recent, clear } = useRecentSearches();

  function confirmClear() {
    Alert.alert('לנקות את ההיסטוריה?', 'כל החיפושים וההצגות שפתחתם יימחקו מהרשימה.', [
      { text: 'ביטול', style: 'cancel' },
      {
        text: 'ניקוי',
        style: 'destructive',
        onPress: () => {
          clear();
          // Nothing left to look at, so the screen has no reason to stay.
          router.back();
        },
      },
    ]);
  }

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="חזרה"
            hitSlop={Spacing.three}>
            <Ionicons name={BackChevron} size={26} color={Colors.text} />
          </Pressable>

          {recent.length > 0 ? (
            <Pressable onPress={confirmClear} accessibilityRole="button" hitSlop={Spacing.two}>
              <ThemedText type="small" themeColor="destructive">
                ניקוי
              </ThemedText>
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}>
          <ThemedText type="title">היסטוריית חיפושים</ThemedText>

          {recent.length === 0 ? (
            <ThemedText type="small" themeColor="textSecondary">
              אין עדיין היסטוריה. כל חיפוש והצגה שתפתחו יופיעו כאן.
            </ThemedText>
          ) : (
            recent.map((entry) => (
              <RecentRow
                key={recentKey(entry)}
                entry={entry}
                onPress={() => {
                  if (entry.kind === 'show') {
                    router.push({ pathname: '/show/[id]', params: { id: entry.id } });
                    return;
                  }
                  // A query has to go back to the screen that owns the field.
                  // `replace` rather than `push`, so the history screen does
                  // not sit under the results waiting to be returned to.
                  router.replace({ pathname: '/search', params: { q: entry.text } });
                }}
              />
            ))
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.two,
  },
  content: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
  },
});
