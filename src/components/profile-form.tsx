import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AvatarPicker } from './avatar-picker';
import { ThemedText } from './themed-text';

import { REGIONS } from '@/constants/regions';
import { Colors, Fonts, Radius, Spacing } from '@/constants/theme';
import { uploadAvatar } from '@/data/avatar';
import {
  BIO_MAX,
  UNIQUE_VIOLATION,
  isUsernameAvailable,
  type ProfileEdits,
} from '@/data/profile';

/** Mirrors the database's own format check, so the user hears it first. */
const USERNAME_MIN = 3;
const USERNAME_MAX = 20;

/** How long typing has to pause before the name is looked up. */
const AVAILABILITY_DEBOUNCE_MS = 400;

export type ProfileFormValues = ProfileEdits & { isPublic: boolean };

/**
 * The one form behind both "finish signing up" and "edit your profile".
 *
 * Shared rather than duplicated because the two screens are the same fields
 * with different framing, and two copies of a form is how one of them ends
 * up validating a username differently from the other.
 *
 * What the screens still decide for themselves: whether the privacy switch
 * appears, what the button says, the note under it, and where the user goes
 * afterwards.
 *
 * Flat on purpose: solid fills and 1px hairlines from the `flat*` tokens, no
 * glass and no glow. The button is pinned below the scrolling fields so it
 * is always in reach, and rides up with the keyboard.
 */
export function ProfileForm({
  initial,
  submitLabel,
  footnote,
  showPrivacy = false,
  userId,
  onSubmit,
}: {
  initial?: Partial<ProfileFormValues>;
  submitLabel: string;
  /** A short note under the button. */
  footnote?: string;
  showPrivacy?: boolean;
  /** Whose folder a picked avatar is uploaded into. Absent before sign-in. */
  userId?: string;
  onSubmit: (values: ProfileFormValues) => Promise<void>;
}) {
  const insets = useSafeAreaInsets();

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

  /*
   * Whether the typed name is free, as far as the app can see.
   *
   * Keyed by the name it answers for, so a slow reply for "noa" can never
   * mark "noam" as free. The user's own current name is free to them by
   * definition and is never looked up — on an open profile the public view
   * would report it as taken.
   *
   * It cannot see names held by closed profiles (see `isUsernameAvailable`),
   * so the tick means "well-formed and not visibly taken". The unique index
   * still has the final word, and a clash surfaces on save as before.
   */
  const ownName = initial?.username ?? '';
  const [lookup, setLookup] = useState<{ name: string; free: boolean } | null>(null);
  const needsLookup = username.length > 0 && !usernameProblem && username !== ownName;

  useEffect(() => {
    if (!needsLookup) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      isUsernameAvailable(username)
        .then((free) => {
          if (!cancelled) setLookup({ name: username, free });
        })
        // A failed lookup shows nothing rather than a wrong answer; the
        // save is still the real check.
        .catch(() => {});
    }, AVAILABILITY_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, needsLookup]);

  const answered = lookup?.name === username ? lookup : null;
  const usernameTaken = needsLookup && answered?.free === false;
  const usernameOk =
    username.length > 0 && !usernameProblem && (username === ownName || answered?.free === true);

  const canSave =
    trimmedName.length > 0 &&
    username.length > 0 &&
    !usernameProblem &&
    !usernameTaken &&
    !birthProblem &&
    !saving;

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
        style={styles.fill}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <AvatarPicker imageUrl={initial?.imageUrl} onPicked={setPicked} />

        <Field label="שם">
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder="איך קוראים לך?"
            placeholderTextColor={Colors.flatTextHint}
            style={styles.input}
            accessibilityLabel="שם"
            returnKeyType="next"
          />
        </Field>

        <Field
          label="שם משתמש"
          hint={`אותיות באנגלית ומספרים, ${USERNAME_MIN}-${USERNAME_MAX} תווים. כך יראו אותך אחרים.`}>
          <View
            style={[
              styles.inputBox,
              styles.usernameRow,
              (usernameProblem || usernameTaken) && styles.inputBoxProblem,
            ]}>
            <ThemedText style={styles.at}>@</ThemedText>
            <TextInput
              value={username}
              // Lowercased as it is typed rather than corrected on save, so
              // what the field shows is what will be stored.
              onChangeText={(next) => setUsername(next.toLowerCase().trim())}
              placeholder="noam"
              placeholderTextColor={Colors.flatTextHint}
              style={styles.usernameInput}
              accessibilityLabel="שם משתמש"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={USERNAME_MAX}
              returnKeyType="next"
            />
            {usernameOk ? (
              <View
                style={styles.check}
                accessible
                accessibilityLabel="שם המשתמש תקין">
                <Ionicons name="checkmark" size={14} color={Colors.onSuccess} />
              </View>
            ) : null}
          </View>
          {usernameProblem || usernameTaken ? (
            <ThemedText style={[styles.hint, styles.problem]}>
              {usernameProblem ?? 'שם המשתמש הזה כבר תפוס.'}
            </ThemedText>
          ) : null}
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
                    selected && styles.regionSelected,
                    pressed && styles.pressed,
                  ]}>
                  <ThemedText
                    style={[styles.regionLabel, selected && styles.regionLabelSelected]}>
                    {option}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        </Field>

        <Field label="קצת עליך" optional hint={`עד ${BIO_MAX} תווים · ${bio.length}`}>
          <TextInput
            value={bio}
            onChangeText={setBio}
            placeholder="מה אתם אוהבים לראות?"
            placeholderTextColor={Colors.flatTextHint}
            style={[styles.input, styles.bio]}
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
            placeholderTextColor={Colors.flatTextHint}
            style={styles.input}
            accessibilityLabel="טלפון"
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
          />
        </Field>

        <Field label="יום הולדת" optional hint="למשל 14.3.1990">
          <TextInput
            value={birthDate}
            onChangeText={setBirthDate}
            placeholder="14.3.1990"
            placeholderTextColor={Colors.flatTextHint}
            style={[styles.input, birthProblem && styles.inputBoxProblem]}
            accessibilityLabel="יום הולדת"
            keyboardType="numbers-and-punctuation"
            returnKeyType="done"
          />
          {birthProblem ? (
            <ThemedText style={[styles.hint, styles.problem]}>תאריך לא תקין.</ThemedText>
          ) : null}
        </Field>

        {showPrivacy ? (
          <View style={styles.privacyGroup}>
            <View style={styles.privacy}>
              <View style={styles.privacyText}>
                <ThemedText type="smallBold">פרופיל ציבורי</ThemedText>
                {/* Says exactly what opening it publishes, and exactly what it
                    does not. Someone toggling this is consenting to something
                    and deserves to know its shape. */}
                <ThemedText style={styles.hint}>
                  אחרים יוכלו לראות את השם, שם המשתמש, הביו וההצגות שראיתם — כולל אלה
                  שהוספתם ידנית.
                </ThemedText>
              </View>
              <Switch
                value={isPublic}
                onValueChange={setIsPublic}
                accessibilityLabel="פרופיל ציבורי"
                trackColor={{ true: Colors.cta, false: Colors.flatHairline }}
              />
            </View>

            {/* Only while the profile is open at all. Offering to publish
                plans on a closed profile would be offering a setting that
                does nothing — and the database agrees: `profile_shows_wants`
                returns false unless both are on. */}
            {isPublic ? (
              <View style={styles.privacy}>
                <View style={styles.privacyText}>
                  <ThemedText type="smallBold">גם ״רוצה לראות״</ThemedText>
                  <ThemedText style={styles.hint}>
                    פרסום ההצגות שאתם מתכננים לראות. זה אומר לאחרים איפה אתם עשויים
                    להיות בערב מסוים, ולכן הוא כבוי כברירת מחדל ונפרד מהמתג שמעליו.
                  </ThemedText>
                </View>
                <Switch
                  value={wantsArePublic}
                  onValueChange={setWantsArePublic}
                  accessibilityLabel="פרסום רשימת רוצה לראות"
                  trackColor={{ true: Colors.cta, false: Colors.flatHairline }}
                />
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
        {error ? (
          <ThemedText style={[styles.hint, styles.problem, styles.centered]}>{error}</ThemedText>
        ) : null}

        <Pressable
          onPress={submit}
          disabled={!canSave}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canSave }}
          style={({ pressed }) => [
            styles.submit,
            // Dimmed rather than recoloured, so the disabled state needs no
            // second colour pair to keep legible.
            { opacity: !canSave ? 0.4 : pressed ? 0.85 : 1 },
          ]}>
          {saving ? (
            <ActivityIndicator color={Colors.onCta} />
          ) : (
            <ThemedText style={styles.submitLabel}>{submitLabel}</ThemedText>
          )}
        </Pressable>

        {footnote ? (
          <ThemedText style={[styles.hint, styles.centered]}>{footnote}</ThemedText>
        ) : null}
      </View>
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
      <ThemedText style={styles.label}>
        {label}
        {optional ? <ThemedText style={styles.optional}>{'  '}(רשות)</ThemedText> : null}
      </ThemedText>
      {children}
      {hint ? <ThemedText style={styles.hint}>{hint}</ThemedText> : null}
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

const INPUT_HEIGHT = 50;
const CHECK = 22;

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    paddingTop: Spacing.two,
    paddingBottom: Spacing.four,
    gap: Spacing.four,
  },
  field: {
    gap: Spacing.two,
  },
  label: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: Fonts.bodyMedium,
    color: Colors.text,
  },
  optional: {
    fontSize: 12,
    fontFamily: Fonts.body,
    color: Colors.flatTextHint,
  },
  hint: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Fonts.body,
    color: Colors.flatTextHint,
  },
  problem: {
    color: Colors.primary,
  },
  inputBox: {
    minHeight: INPUT_HEIGHT,
    backgroundColor: Colors.flatSurface,
    borderWidth: 1,
    borderColor: Colors.flatHairline,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
  },
  inputBoxProblem: {
    borderColor: Colors.primary,
  },
  input: {
    minHeight: INPUT_HEIGHT,
    backgroundColor: Colors.flatSurface,
    borderWidth: 1,
    borderColor: Colors.flatHairline,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
    paddingVertical: 0,
    color: Colors.text,
    fontSize: 16,
    // `TextInput` does not inherit the app's font the way `ThemedText` does.
    fontFamily: Fonts.body,
    // Android gives inputs extra vertical padding no other text has.
    includeFontPadding: false,
  },
  bio: {
    // Room for the three lines 160 characters comes to in Hebrew, so the
    // field does not grow as it is typed into.
    minHeight: 84,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.three,
  },
  usernameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.half,
    // The whole row is laid out left-to-right, not only the text in it: a
    // handle is Latin, and `@` belongs glued to its left edge. Under the
    // app's RTL a plain row put the `@` on the right, across the field
    // from the name it prefixes. The tick lands on the row's far end.
    direction: 'ltr',
  },
  at: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: Fonts.body,
    color: Colors.flatTextSecondary,
  },
  usernameInput: {
    flex: 1,
    alignSelf: 'stretch',
    color: Colors.text,
    fontSize: 16,
    fontFamily: Fonts.body,
    paddingVertical: 0,
    includeFontPadding: false,
    // `auto` with an explicit `ltr` base, not `textAlign: 'left'`: RN mirrors
    // left/right for text under an RTL layout, so asking for left produced
    // right. See `themed-text.tsx` for the swap and the source of it.
    textAlign: 'auto',
    writingDirection: 'ltr',
  },
  check: {
    width: CHECK,
    height: CHECK,
    borderRadius: CHECK / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.success,
  },
  regions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  region: {
    backgroundColor: Colors.flatSurface,
    borderWidth: 1,
    borderColor: Colors.flatHairline,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  regionSelected: {
    backgroundColor: Colors.cta,
    borderColor: Colors.cta,
  },
  regionLabel: {
    fontSize: 14,
    lineHeight: 18,
    fontFamily: Fonts.body,
    color: Colors.flatTextSoft,
  },
  regionLabelSelected: {
    fontFamily: Fonts.bodyMedium,
    color: Colors.onCta,
  },
  privacyGroup: {
    gap: Spacing.two,
  },
  privacy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 12,
    backgroundColor: Colors.flatSurface,
    borderWidth: 1,
    borderColor: Colors.flatHairline,
  },
  privacyText: {
    flex: 1,
    gap: Spacing.one,
  },
  footer: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
  },
  submit: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: Radius.control,
    backgroundColor: Colors.cta,
  },
  submitLabel: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: Fonts.bodyBold,
    color: Colors.onCta,
  },
  centered: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
