import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileForm } from '@/components/profile-form';
import { ThemedText } from '@/components/themed-text';
import { Colors, Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { saveOwnProfile } from '@/data/profile';
import { useAuth } from '@/hooks/use-auth';
import { useProfile } from '@/hooks/use-profile';

/**
 * Collects who somebody is, once, straight after their first sign-in.
 *
 * There is no sign-up form to hang this on — signing in with an emailed link
 * produces an account that knows an address and nothing else. So it happens
 * here instead, and it blocks: an account with no username cannot be
 * attributed, and a public review with no author is worse than no review.
 *
 * No privacy switch here, on purpose. Everything starts closed, and asking
 * somebody to decide about visibility before they have seen what the app
 * even shows is asking them to guess. The switch lives in the profile, where
 * it can be answered with context.
 *
 * A solid matte ground rather than the app's gradient: this screen and
 * sign-in are drawn from the flat token set in `theme.ts`.
 */
export default function CompleteProfileScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { refresh } = useProfile();

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <ThemedText style={styles.title}>נעים להכיר</ThemedText>
          {/* Says only what is true. The region is stored, but nothing in the
              app is tailored by it yet, so the copy does not promise that. */}
          <ThemedText style={styles.intro}>
            עוד כמה פרטים ואפשר להתחיל. רק השם ושם המשתמש נדרשים.
          </ThemedText>
        </View>

        <ProfileForm
          userId={user?.id}
          submitLabel="שמור והמשך"
          footnote="הפרופיל שלך סגור כברירת מחדל. אפשר לשנות בהגדרות."
          onSubmit={async (values) => {
            if (!user) return;
            await saveOwnProfile(user.id, values);
            // Re-read before leaving, and await it. The gate that sent the
            // user here watches the profile held in memory, not the
            // database — without this it still sees no username and bounces
            // them straight back to this screen.
            await refresh();
            router.replace('/');
          }}
        />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.flatBackground,
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four - Spacing.one,
    paddingTop: Spacing.four,
    gap: Spacing.four,
  },
  header: {
    gap: Spacing.two,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: Fonts.bodyBold,
    color: Colors.text,
  },
  intro: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Fonts.body,
    color: Colors.flatTextSecondary,
  },
});
