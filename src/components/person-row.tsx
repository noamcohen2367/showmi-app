import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { FigureIcon } from './figure-icon';
import { ThemedText } from './themed-text';

import { ForwardChevron } from '@/constants/icons';
import { Colors, Radius, Spacing } from '@/constants/theme';
import type { PublicProfile } from '@/data/profile';

const AVATAR = 44;

/**
 * One person in a list of people, opening their profile.
 *
 * The avatar is the logo's figure rather than the initial of their name.
 * An initial looks like a real avatar that failed to load; the figure looks
 * like what it is, which is a person this app has no photograph of.
 */
export function PersonRow({ person }: { person: PublicProfile }) {
  const router = useRouter();

  return (
    <Pressable
      onPress={() => router.push(`/u/${person.username}`)}
      accessibilityRole="button"
      accessibilityLabel={person.fullName ?? person.username}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.avatar}>
        {person.imageUrl ? (
          <Image
            source={{ uri: person.imageUrl }}
            style={styles.avatarImage}
            contentFit="cover"
            transition={150}
          />
        ) : (
          <FigureIcon size={AVATAR * 0.6} color={Colors.textSecondary} />
        )}
      </View>

      <View style={styles.text}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {person.fullName ?? person.username}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.handle}>
          @{person.username}
        </ThemedText>
        {person.bio ? (
          <ThemedText type="small" themeColor="textMuted" numberOfLines={1}>
            {person.bio}
          </ThemedText>
        ) : null}
      </View>

      <Ionicons name={ForwardChevron} size={18} color={Colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.group,
    backgroundColor: Colors.backgroundElement,
    // See `theme.ts`: the raised fill is barely lighter than the bottom of
    // the page gradient, so the border is what makes this read as a row.
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.glassBorder,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    // Clips the photograph to the circle.
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.glass,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
  },
  text: {
    flex: 1,
    gap: Spacing.half,
  },
  handle: {
    // Latin text, so it reads left-to-right even on a right-to-left screen.
    //
    // `auto` plus an explicit `ltr` base, rather than `textAlign: 'left'`:
    // RN mirrors left/right for text under an RTL layout, so asking for
    // left here produced right. See `themed-text.tsx` for the swap.
    textAlign: 'auto',
    writingDirection: 'ltr',
  },
  pressed: {
    opacity: 0.7,
  },
});
