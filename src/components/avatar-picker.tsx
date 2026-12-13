import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from './themed-text';

import { Colors, Fonts, Spacing } from '@/constants/theme';

const SIZE = 96;

/**
 * Picks and previews a profile picture.
 *
 * It does not upload. The picked image is handed up as base64 and the form
 * sends it with everything else on save — so choosing a photo and then
 * abandoning the form leaves nothing behind, and one failed save does not
 * leave a picture stored against a name that never changed.
 */
export function AvatarPicker({
  imageUrl,
  onPicked,
}: {
  /** What is currently saved, if anything. */
  imageUrl?: string | null;
  onPicked: (picked: { base64: string; extension: string; mimeType: string }) => void;
}) {
  // The local URI of a freshly picked image, shown in place of the saved one
  // so the choice is visible before it is saved.
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function pick() {
    setBusy(true);
    try {
      // The permission prompt is the picker's own on iOS 14+, which is why
      // nothing is requested up front: the OS shows a limited-library
      // picker without the app ever holding photo access.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        // Square, because every place it is drawn is a circle.
        aspect: [1, 1],
        // Recompressed on the way out. The image is drawn at 96 points, so
        // sending the camera's original — several megabytes, on whatever
        // connection the user is standing on — buys nothing.
        quality: 0.6,
        base64: true,
      });

      if (result.canceled) return;

      const asset = result.assets[0];
      if (!asset?.base64) {
        Alert.alert('לא הצלחנו לקרוא את התמונה', 'נסו תמונה אחרת.');
        return;
      }

      const mimeType = asset.mimeType ?? 'image/jpeg';
      const extension = mimeType.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';

      setPreview(asset.uri);
      onPicked({ base64: asset.base64, extension, mimeType });
    } catch {
      Alert.alert('לא הצלחנו לפתוח את הגלריה', 'נסו שוב.');
    } finally {
      setBusy(false);
    }
  }

  const shown = preview ?? imageUrl ?? null;

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => void pick()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={shown ? 'החלפת תמונת הפרופיל' : 'הוספת תמונת פרופיל'}
        style={({ pressed }) => [styles.frame, pressed && styles.pressed]}>
        {/* The circle clips; the badge sits outside it, on its edge, so the
            two are siblings rather than one inside the other. */}
        <View style={styles.circle}>
          {shown ? (
            <Image source={{ uri: shown }} style={styles.image} contentFit="cover" transition={150} />
          ) : (
            <Ionicons name="person-outline" size={SIZE * 0.42} color={Colors.flatTextSoft} />
          )}

          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color={Colors.onImage} />
            </View>
          ) : null}
        </View>

        <View style={styles.badge}>
          <Ionicons name="camera-outline" size={15} color={Colors.text} />
        </View>
      </Pressable>

      <ThemedText style={styles.label} onPress={() => void pick()}>
        {shown ? 'החלפת תמונה' : 'הוספת תמונה'}
      </ThemedText>
    </View>
  );
}

const BADGE = 28;

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  frame: {
    width: SIZE,
    height: SIZE,
  },
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: Colors.flatSurface,
    borderWidth: 1,
    borderColor: Colors.flatHairline,
  },
  badge: {
    position: 'absolute',
    bottom: 0,
    // `start`, not `right`: under the app's forced RTL, RN swaps left and
    // right, so the physical bottom-right corner is the start edge.
    start: 0,
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.flatSurface,
    borderWidth: 1,
    borderColor: Colors.flatHairline,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Fonts.bodyMedium,
    color: Colors.flatTextSecondary,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  busy: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  pressed: {
    opacity: 0.7,
  },
});
