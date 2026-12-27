import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Pressable } from '@/components/pressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BackChevron, ForwardChevron } from '@/constants/icons';
import { Colors, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { supabase } from '@/data/supabase';
import { useAuth } from '@/hooks/use-auth';
import { useProfile } from '@/hooks/use-profile';

type Row = {
  icon: ReactNode;
  label: string;
  /** Trailing text, e.g. the signed-in handle on the account row. */
  detail?: string;
  onPress?: () => void;
};

/**
 * Settings.
 *
 * Its own screen now rather than the whole of the profile tab. The profile
 * is a place you show people; this is the place you change things, and the
 * two were fighting over one tab.
 *
 * Deliberately has no billing, payment method, or order-history rows —
 * ticket purchases always happen on the official ticketing site, never here.
 */
export default function SettingsScreen() {
  const router = useRouter();
  const { user, ready } = useAuth();
  const { profile } = useProfile();
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    // No local state to clear afterwards: `onAuthStateChange` in
    // `AuthProvider` is what everything reads, and it fires on its own.
    const { error } = await supabase.auth.signOut();
    setSigningOut(false);
    if (error) Alert.alert('לא הצלחנו להתנתק', 'בדקו את החיבור ונסו שוב.');
  }

  function confirmSignOut() {
    Alert.alert('להתנתק?', 'הרשימה שלכם תישאר בחשבון ותחזור בהתחברות הבאה.', [
      { text: 'ביטול', style: 'cancel' },
      { text: 'התנתקות', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  const rows: Row[] = [
    {
      icon: <Ionicons name="person-outline" size={20} color={Colors.textSecondary} />,
      label: 'החשבון שלי',
      // Prefers the username over the email: it is what other people see, and
      // it is what this row leads to editing. `ready` is false only for the
      // moment it takes to read the keychain — showing "not signed in" during
      // it would tell a returning user the wrong thing, so the row stays
      // blank until the answer is known.
      detail: ready ? (profile?.username ? `@${profile.username}` : (user?.email ?? 'התחברות')) : undefined,
      onPress: user ? () => router.push('/edit-profile') : () => router.push('/sign-in'),
    },
    {
      icon: <Ionicons name="notifications-outline" size={20} color={Colors.textSecondary} />,
      label: 'התראות',
    },
    {
      icon: <Ionicons name="globe-outline" size={20} color={Colors.textSecondary} />,
      label: 'המקורות שאנחנו מרכזים',
    },
  ];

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
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ThemedText type="title">הגדרות</ThemedText>

          <View style={styles.group}>
            {rows.map((row, index) => (
              <Pressable
                key={row.label}
                onPress={row.onPress}
                disabled={!row.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.row,
                  index === 0 && styles.rowFirst,
                  index === rows.length - 1 && styles.rowLast,
                  // A row with nothing behind it yet is dimmed rather than
                  // hidden, so it reads as "not yet" instead of as missing.
                  !row.onPress && styles.rowInert,
                  pressed && row.onPress && styles.pressed,
                ]}>
                {row.icon}
                <ThemedText style={styles.rowLabel}>{row.label}</ThemedText>
                {row.detail ? (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                    {row.detail}
                  </ThemedText>
                ) : null}
                {row.onPress ? (
                  // RTL: "forward" (deeper into the row) points left.
                  <Ionicons name={ForwardChevron} size={18} color={Colors.textSecondary} />
                ) : null}
              </Pressable>
            ))}
          </View>

          {user ? (
            <Pressable
              onPress={confirmSignOut}
              disabled={signingOut}
              accessibilityRole="button"
              style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
              <ThemedText type="smallBold" themeColor="destructive">
                {signingOut ? 'מתנתק…' : 'התנתקות'}
              </ThemedText>
            </Pressable>
          ) : null}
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
    gap: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
  },
  group: {
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    backgroundColor: Colors.backgroundElement,
    // The fill is only 1.08:1 against the bottom of the page's gradient —
    // as light as it can be without `primary` on it failing AA — so the
    // edge is what actually separates a row from the page down there.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.glassBorder,
  },
  rowFirst: {
    borderTopLeftRadius: Radius.group,
    borderTopRightRadius: Radius.group,
  },
  rowLast: {
    borderBottomLeftRadius: Radius.group,
    borderBottomRightRadius: Radius.group,
  },
  rowInert: {
    opacity: 0.5,
  },
  rowLabel: {
    flex: 1,
  },
  signOut: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.two,
  },
  pressed: {
    opacity: 0.7,
  },
});
