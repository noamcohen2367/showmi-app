import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';

import { AvatarPicker } from './avatar-picker';
import { ThemedText } from './themed-text';

import { REGIONS } from '@/constants/regions';
import { Fonts, Spacing } from '@/constants/theme';
import { uploadAvatar } from '@/data/avatar';
import { BIO_MAX, UNIQUE_VIOLATION, type ProfileEdits } from '@/data/profile';
import { useTheme } from '@/hooks/use-theme';

/** Mirrors the database's own format check, so the user hears it first. */
const USERNAME_MIN = 3;
const USERNAME_MAX = 20;

export type ProfileFormValues = ProfileEdits & { isPublic: boolean };

/**
 * The one form behind both "finish signing up" and "edit your profile".
 *
 * Shared rather than duplicated because the two screens are the same fields
 * with different framing, and two copies of a form is how one of them ends
 * up validating a username differently from the other.
 *
 * What the screens still decide for themselves: whether the privacy switch
 * appears, what the button says, and where the user goes afterwards.
 */
export function ProfileForm({
  initial,
  submitLabel,
  showPrivacy = false,
  userId,
  onSubmit,
}: {
  initial?: Partial<ProfileFormValues>;
  submitLabel: string;
  showPrivacy?: boolean;
  /** Whose folder a picked avatar is uploaded into. Absent before sign-in. */
  userId?: string;
  onSubmit: (values: ProfileFormValues) => Promise<void>;
}) {
  const theme = useTheme();

  const [fullName, setFullName] = useState(initial?.fullName ?? '');
  const [username, setUsername] = useState(initial?.username ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [region, setRegion] = useState<string | null>(initial?.region ?? null);
  const [bio, setBio] = useState(initial?.bio ?? '');
  // Held until save, not uploaded on pick — see `AvatarPicker`. Abandoning
  // the form leaves nothing in the bucket.
  const [picked, setPicked] = useState<{
    base64: string;
    extension: string;
    mimeType: string;
  } | null>(null);
  const [birthDate, setBirthDate] = useState(initial?.birthDate ? formatBirthDate(initial.birthDate) : '');
  const [isPublic, setIsPublic] = useState(initial?.isPublic ?? false);
  const [wantsArePublic, setWantsArePublic] = useState(initial?.wantsArePublic ?? false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmedName = fullName.trim();
  const usernameProblem = validateUsername(username);
  const birthProblem = birthDate.trim() ? parseBirthDate(birthDate) === null : false;

  const canSave =
    trimmedName.length > 0 && username.length > 0 && !usernameProblem && !birthProblem && !saving;

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      // Uploaded here rather than in the picker, so a picture only reaches
      // the bucket as part of a save that is actually going through.
      let imageUrl: string | undefined;
      if (picked && userId) {
        imageUrl = await uploadAvatar({ userId, ...picked });
      }

      await onSubmit({
        fullName: trimmedName,
        username,
        ...(imageUrl ? { imageUrl } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(region ? { region } : {}),
        ...(birthDate.trim() ? { birthDate: parseBirthDate(birthDate) ?? undefined } : {}),
        bio,
        isPublic,
        // Forced off whenever the profile itself is closed, rather than
        // merely hidden while it is. Leaving a stale `true` in the column
        // would mean that reopening the profile silently republishes plans
        // the user turned off — a switch that remembers a decision the user
        // has since reversed is worse than one that forgets.
        wantsArePublic: isPublic && wantsArePublic,
      });
    } catch (caught) {
      // The unique index is what really decides whether a name is free: a
      // check beforehand cannot see names held by people whose profile is
      // closed, because those rows are not in the public view.
      const code = (caught as { code?: string })?.code;
      setError(
        code === UNIQUE_VIOLATION
          ? 'שם המשתמש הזה כבר תפוס. נסו אחר.'
          : 'לא הצלחנו לשמור. בדקו את החיבור ונסו שוב.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <AvatarPicker imageUrl={initial?.imageUrl} onPicked={setPicked} />

        <Field label="שם">
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder="איך קוראים לך?"
            placeholderTextColor={theme.textSecondary}
            style={[styles.input, { color: theme.text, borderColor: theme.backgroundSelected }]}
            accessibilityLabel="שם"
            returnKeyType="next"
          />
        </Field>

        <Field
          label="שם משתמש"
          hint={`אותיות באנגלית וספרות, ${USERNAME_MIN}–${USERNAME_MAX} תווים. כך יראו אותך אחרים.`}>
          <View
            style={[
              styles.usernameRow,
              { borderColor: usernameProblem ? theme.primary : theme.backgroundSelected },
            ]}>
            <ThemedText themeColor="textSecondary" style={styles.at}>
              @
            </ThemedText>
            <TextInput
              value={username}
              // Lowercased as it is typed rather than corrected on save, so
              // what the field shows is what will be stored.
              onChangeText={(next) => setUsername(next.toLowerCase().trim())}
              placeholder="noam"
              placeholderTextColor={theme.textSecondary}
              style={[styles.usernameInput, { color: theme.text }]}
              accessibilityLabel="שם משתמש"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={USERNAME_MAX}
              returnKeyType="next"
            />
          </View>
          {usernameProblem ? (
            <ThemedText type="small" themeColor="primary">
              {usernameProblem}
            </ThemedText>
          ) : null}
        </Field>

        <Field label="קצת עליך" optional hint={`עד ${BIO_MAX} תווים · ${bio.length}`}>
          <TextInput
            value={bio}
            onChangeText={setBio}
            placeholder="מה אתם אוהבים לראות?"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.input,
              styles.bio,
              { color: theme.text, borderColor: theme.backgroundSelected },
            ]}
            accessibilityLabel="קצת עליך"
            multiline
            textAlignVertical="top"
            // Capped in the field as well as in the database. Letting someone
            // type 400 characters and then refusing the save is a worse way
            // to tell them the limit than not letting them past it.
            maxLength={BIO_MAX}
          />
        </Field>

        <Field label="טלפון" optional>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            placeholder="050-0000000"
            placeholderTextColor={theme.textSecondary}
            style={[styles.input, { color: theme.text, borderColor: theme.backgroundSelected }]}
            accessibilityLabel="טלפון"
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
          />
        </Field>

        <Field label="אזור מגורים" optional>
          <View style={styles.regions}>
            {REGIONS.map((option) => {
              const selected = region === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => setRegion(selected ? null : option)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.region,
                    {
                      backgroundColor: selected ? theme.primarySoft : theme.backgroundElement,
                      borderColor: selected ? theme.primary : 'transparent',
                    },
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText type="small" themeColor={selected ? 'primary' : 'text'}>
                    {option}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </Field>

        <Field label="יום הולדת" optional hint="למשל 14.3.1990">
          <TextInput
            value={birthDate}
            onChangeText={setBirthDate}
            placeholder="14.3.1990"
            placeholderTextColor={theme.textSecondary}
            style={[
              styles.input,
              {
                color: theme.text,
                borderColor: birthProblem ? theme.primary : theme.backgroundSelected,
              },
            ]}
            accessibilityLabel="יום הולדת"
            keyboardType="numbers-and-punctuation"
            returnKeyType="done"
          />
          {birthProblem ? (
            <ThemedText type="small" themeColor="primary">
              תאריך לא תקין.
            </ThemedText>
          ) : null}
        </Field>

        {showPrivacy ? (
          <View style={styles.privacyGroup}>
            <View style={[styles.privacy, { backgroundColor: theme.backgroundElement }]}>
              <View style={styles.privacyText}>
                <ThemedText type="smallBold">פרופיל ציבורי</ThemedText>
                {/* Says exactly what opening it publishes, and exactly what it
                    does not. Someone toggling this is consenting to something
                    and deserves to know its shape. */}
                <ThemedText type="small" themeColor="textSecondary">
                  אחרים יוכלו לראות את השם, שם המשתמש, הביו וההצגות שראיתם — כולל אלה
                  שהוספתם ידנית.
                </ThemedText>
              </View>
              <Switch
                value={isPublic}
                onValueChange={setIsPublic}
                accessibilityLabel="פרופיל ציבורי"
                trackColor={{ true: theme.primary, false: theme.backgroundSelected }}
              />
            </View>

            {/* Only while the profile is open at all. Offering to publish
                plans on a closed profile would be offering a setting that
                does nothing — and the database agrees: `profile_shows_wants`
                returns false unless both are on. */}
            {isPublic ? (
              <View style={[styles.privacy, { backgroundColor: theme.backgroundElement }]}>
                <View style={styles.privacyText}>
                  <ThemedText type="smallBold">גם ״רוצה לראות״</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    פרסום ההצגות שאתם מתכננים לראות. זה אומר לאחרים איפה אתם עשויים
                    להיות בערב מסוים, ולכן הוא כבוי כברירת מחדל ונפרד מהמתג שמעליו.
                  </ThemedText>
                </View>
                <Switch
                  value={wantsArePublic}
                  onValueChange={setWantsArePublic}
                  accessibilityLabel="פרסום רשימת רוצה לראות"
                  trackColor={{ true: theme.primary, false: theme.backgroundSelected }}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        <Pressable
          onPress={submit}
          disabled={!canSave}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSave }}
          style={({ pressed }) => [
            styles.submit,
            { backgroundColor: theme.primary, opacity: !canSave ? 0.5 : pressed ? 0.8 : 1 },
          ]}>
          {saving ? (
            <ActivityIndicator color={theme.background} />
          ) : (
            <ThemedText type="smallBold" style={{ color: theme.background }}>
              {submitLabel}
            </ThemedText>
          )}
        </Pressable>

        {error ? (
          <ThemedText type="small" themeColor="primary" style={styles.centered}>
            {error}
          </ThemedText>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  hint,
  optional = false,
  children,
}: {
  label: string;
  hint?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">
        {label}
        {optional ? (
          <ThemedText type="small" themeColor="textSecondary">
            {'  '}(רשות)
          </ThemedText>
        ) : null}
      </ThemedText>
      {children}
      {hint ? (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      ) : null}
    </View>
  );
}

export function validateUsername(value: string): string | null {
  if (!value) return null;
  if (value.length < USERNAME_MIN) return `לפחות ${USERNAME_MIN} תווים.`;
  if (!/^[a-z0-9_]+$/.test(value)) return 'אותיות באנגלית קטנות, ספרות וקו תחתון בלבד.';
  return null;
}

/** `14.3.1990` → `1990-03-14`, or null if it is not a real past date. */
export function parseBirthDate(input: string): string | null {
  const parts = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(input.trim());
  if (!parts) return null;

  const [day, month, year] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  // Rebuilt and compared rather than range-checked, so 31.2 is rejected as
  // the impossible date it is instead of rolling over into March.
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date.getTime() >= Date.now() ||
    year < new Date().getFullYear() - 130
  ) {
    return null;
  }

  return date.toISOString().slice(0, 10);
}

/** `1990-03-14` → `14.3.1990`, the shape the field accepts back. */
function formatBirthDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${Number(day)}.${Number(month)}.${year}`;
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    paddingBottom: Spacing.six,
    gap: Spacing.four,
  },
  field: {
    gap: Spacing.two,
  },
  input: {
    fontSize: 16,
    // `TextInput` does not inherit the app's font the way `ThemedText` does.
    fontFamily: Fonts.body,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    // Android gives inputs extra vertical padding no other text has.
    includeFontPadding: false,
  },
  bio: {
    // Room for the three lines 160 characters comes to in Hebrew, so the
    // field does not grow as it is typed into.
    minHeight: 84,
  },
  usernameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
  at: {
    fontSize: 16,
  },
  usernameInput: {
    flex: 1,
    fontSize: 16,
    fontFamily: Fonts.body,
    paddingVertical: Spacing.three,
    includeFontPadding: false,
    // A username is Latin; it stays left-to-right on a right-to-left screen.
    //
    // `auto` with an explicit `ltr` base, not `textAlign: 'left'`: RN mirrors
    // left/right for text under an RTL layout, so asking for left produced
    // right. See `themed-text.tsx` for the swap and the source of it.
    textAlign: 'auto',
    writingDirection: 'ltr',
  },
  regions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  region: {
    borderWidth: 1,
    borderRadius: Spacing.five,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  privacyGroup: {
    gap: Spacing.two,
  },
  privacy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Spacing.three,
  },
  privacyText: {
    flex: 1,
    gap: Spacing.one,
  },
  submit: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    borderRadius: Spacing.three,
    marginTop: Spacing.two,
  },
  centered: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
