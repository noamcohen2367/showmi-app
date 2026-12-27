import type { AuthError } from '@supabase/supabase-js';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Pressable } from '@/components/pressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EnvelopeTicketIcon } from '@/components/envelope-ticket-icon';
import { ThemedText } from '@/components/themed-text';
import { authRedirectUrl } from '@/data/auth-redirect';
import { supabase } from '@/data/supabase';
import { Colors, Fonts, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';

/**
 * Good enough on purpose. The address is proved by the fact that a link sent
 * to it gets opened, so this only needs to catch a typo before a mail is
 * sent — not to adjudicate what a valid address is, which no regex does well.
 */
function looksLikeEmail(value: string): boolean {
  const trimmed = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

/**
 * Hebrew for why a link could not be sent.
 *
 * Every failure used to collapse into "check your connection", which was
 * actively misleading: it sent the user to look at their wi-fi while the
 * real fault was on the server, and during development it hid the diagnosis
 * completely. The cases below are the ones a person can act on. Anything
 * else keeps its own code in the text — not pretty, but a support message
 * saying `email_provider_disabled` can be searched for, while "try again"
 * cannot.
 */
function sendFailureMessage(error: AuthError): string {
  // No status at all means the request never reached Supabase — DNS, no
  // signal, airplane mode. This is the only case where "check your
  // connection" is honest advice.
  if (!error.status) return 'אין חיבור לאינטרנט. בדוק את החיבור ונסה שוב.';

  switch (error.code) {
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'נשלחו יותר מדי בקשות. נסה שוב בעוד דקה.';
    case 'email_address_invalid':
      return 'כתובת המייל אינה תקינה.';
    case 'validation_failed':
      return 'כתובת המייל אינה תקינה.';
    case 'email_provider_disabled':
    case 'signup_disabled':
      return 'התחברות במייל אינה זמינה כרגע.';
    default:
      return `לא הצלחנו לשלוח את הקישור (${error.code ?? error.status}).`;
  }
}

/**
 * Hebrew for why a typed code was refused. Supabase answers a wrong code and
 * an expired one with the same `otp_expired`, so the message covers both.
 */
function verifyFailureMessage(error: AuthError): string {
  if (!error.status) return 'אין חיבור לאינטרנט. בדוק את החיבור ונסה שוב.';
  switch (error.code) {
    case 'otp_expired':
      return 'הקוד שגוי או שפג תוקפו. בדוק אותו, או בקש קוד חדש.';
    case 'over_request_rate_limit':
      return 'יותר מדי ניסיונות. נסה שוב בעוד דקה.';
    default:
      return `לא הצלחנו לאמת את הקוד (${error.code ?? error.status}).`;
  }
}

/**
 * The length of the code in the mail. Must equal the project's "Email OTP
 * Length" (Auth > Sign In / Providers > Email), which is set to 6: a
 * mismatch cuts the code short and every attempt fails as a wrong code.
 */
const CODE_LENGTH = 6;

type Phase =
  | { kind: 'idle' }
  | { kind: 'sending' }
  /** The mail is out; the screen now waits for the user to leave and return. */
  | { kind: 'sent'; email: string; resendAt: number };

/**
 * How long before a second link may be asked for.
 *
 * Not a made-up delay: Supabase refuses a repeat request for the same address
 * within 60 seconds (Auth > Rate Limits). Offering the button sooner would
 * only offer an error. Change the two together.
 */
const RESEND_COOLDOWN_MS = 60_000;

/**
 * Opens the mail app's inbox, where the link is.
 *
 * iOS has a scheme for exactly that, `message://`. Android has no URL for
 * "the inbox" — that needs an intent with CATEGORY_APP_EMAIL, which means
 * `expo-intent-launcher` — so it falls back to `mailto:`, which opens the
 * mail app on a blank draft; one tap back is the inbox. Web has neither, and
 * the button is not shown there.
 */
async function openMailApp(): Promise<void> {
  const url = Platform.OS === 'ios' ? 'message://' : 'mailto:';
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('לא מצאנו אפליקציית מייל', 'פתח את תיבת המייל שלך ידנית ולחץ על הקישור.');
  }
}

/** `0:25`, from milliseconds. */
function formatCountdown(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Sign-in by emailed link.
 *
 * There is no password field and no account-creation step. Supabase creates
 * the account on first use of a link, so "sign up" and "sign in" are the same
 * action, and there is no password for anyone to lose, reuse or leak.
 *
 * Redeeming the link is NOT handled here — see `AuthProvider`. The mail is
 * often opened long after this screen is gone, or on a cold start, so the
 * callback belongs somewhere always mounted. This screen only sends, and
 * closes itself when a session appears by any route.
 */
export default function SignInScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const { session, callbackError, clearCallbackError } = useAuth();

  const [email, setEmail] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  // The clock the resend countdown is read against. Held in state and
  // ticked by an interval, rather than read from `Date.now()` in render,
  // so render stays pure.
  const [now, setNow] = useState(() => Date.now());

  /**
   * Close if a session appears while this screen is the one on top.
   *
   * `isFocused` is load-bearing. The usual path puts `/auth/callback` above
   * this screen, and that screen does the navigating; without the guard both
   * would react to the same session at the same moment, and this one would
   * pop whatever happened to be on top — the callback screen — leaving the
   * user staring at a sign-in form they had just completed.
   */
  useEffect(() => {
    if (!session || !isFocused) return;
    // On the web this screen is often the first entry in the history (a
    // reload, or a link straight to /sign-in), so there is nothing to go back
    // to. It used to stay open after a successful sign-in, the user pressed
    // the button again, and the spent code came back as an error.
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [session, isFocused, router]);

  /**
   * Web only. Safari decides what a field is from its `name` as much as from
   * `autocomplete`, and this screen prints an email address and the word
   * "mail" right above the code field — so with no name it offered the
   * user's email address instead of the code. react-native-web has no `name`
   * prop, so it is set on the element, found by the `nativeID` it does pass.
   */
  useEffect(() => {
    if (Platform.OS !== 'web' || phase.kind !== 'sent') return;
    document.getElementById('one-time-code')?.setAttribute('name', 'one-time-code');
  }, [phase.kind]);

  const resendAt = phase.kind === 'sent' ? phase.resendAt : null;
  const remaining = resendAt === null ? 0 : Math.max(0, resendAt - now);

  // Ticks only while there is a countdown to show, and stops at zero.
  useEffect(() => {
    if (resendAt === null) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= resendAt) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);

  /**
   * True from the moment a request is fired until it settles.
   *
   * A ref, not state: a tap and a Return can land in the same frame, before
   * a state update from the first has re-rendered anything, and both would
   * read the old `phase`. A ref is current the instant it is written.
   */
  const inFlight = useRef(false);

  async function sendLink(address: string) {
    if (inFlight.current) return;
    inFlight.current = true;

    setPhase({ kind: 'sending' });
    setError(null);
    clearCallbackError();

    try {
      const { error: sendError } = await supabase.auth.signInWithOtp({
        email: address,
        options: { emailRedirectTo: authRedirectUrl() },
      });

      if (!sendError) {
        const sentAt = Date.now();
        setNow(sentAt);
        setCode('');
        setPhase({ kind: 'sent', email: address, resendAt: sentAt + RESEND_COOLDOWN_MS });
        return;
      }

      setPhase({ kind: 'idle' });
      setError(sendFailureMessage(sendError));
    } catch {
      // `signInWithOtp` reports failures in its result, but a throw (a
      // network stack fault) must not leave the screen stuck on a spinner.
      setPhase({ kind: 'idle' });
      setError('אין חיבור לאינטרנט. בדוק את החיבור ונסה שוב.');
    } finally {
      inFlight.current = false;
    }
  }

  /**
   * Signs in with the code from the mail instead of the link.
   *
   * The link only works in the browser that asked for it (the PKCE verifier
   * lives there), and a mail app's built-in browser is not that browser. A
   * typed code needs no verifier, so it works wherever the mail was read.
   * No navigation here: a session appearing closes the screen through the
   * effect above, the same as the link does.
   */
  async function verifyCode(address: string, token: string) {
    // Already signed in: a code is single-use, so a second try can only fail.
    if (inFlight.current || session) return;
    inFlight.current = true;
    setVerifying(true);
    setError(null);
    clearCallbackError();

    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: address,
        token,
        type: 'email',
      });
      if (verifyError) setError(verifyFailureMessage(verifyError));
    } catch {
      setError('אין חיבור לאינטרנט. בדוק את החיבור ונסה שוב.');
    } finally {
      inFlight.current = false;
      setVerifying(false);
    }
  }

  function onCodeChange(value: string) {
    // Digits only: a pasted "123 456" or a code copied with its label still works.
    const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH);
    setCode(digits);
    if (digits.length === CODE_LENGTH && phase.kind === 'sent') {
      Keyboard.dismiss();
      void verifyCode(phase.email, digits);
    }
  }

  const trimmed = email.trim();
  const canSend = looksLikeEmail(trimmed) && phase.kind !== 'sending';
  const message = error ?? callbackError;

  /**
   * The one way the form is submitted — the button and the keyboard's Send
   * key both call this, so they cannot drift apart. It reads the field
   * itself rather than a value captured by either caller.
   */
  function submit() {
    if (!looksLikeEmail(email.trim())) return;
    Keyboard.dismiss();
    void sendLink(email.trim());
  }

  return (
    <View style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="סגירה"
            hitSlop={Spacing.three}
            style={({ pressed }) => pressed && styles.pressed}>
            <Ionicons name="close" size={26} color={Colors.text} />
          </Pressable>
        </View>

        {/* One scroll container for both states, with taps passed through
            while the keyboard is up. Without `handled`, a tap that lands on
            the button while the field is focused is spent dismissing the
            keyboard and never reaches `onPress`. Scrolling also keeps the
            button reachable on a short screen or wherever the keyboard does
            not resize the window. */}
        <KeyboardAvoidingView
          style={styles.fill}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            style={styles.fill}
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {phase.kind === 'sent' ? (
              <View style={styles.sentBlock}>
                <EnvelopeTicketIcon size={72} />
                <View style={styles.textGroup}>
                  <ThemedText style={[styles.title, styles.centered]}>בדוק את המייל</ThemedText>
                  <ThemedText style={[styles.body, styles.centered]}>
                    שלחנו קישור וקוד התחברות אל{' '}
                    {/* Isolated left-to-right, so an address with digits or
                        punctuation keeps its own order inside the Hebrew
                        sentence instead of having its ends reordered. */}
                    <ThemedText style={styles.email}>{`\u2066${phase.email}\u2069`}</ThemedText>
                    . הקלד את הקוד כאן, או פתח את הקישור מהמכשיר הזה.
                  </ThemedText>
                  {/* Not a footnote: opening the link on a desktop after
                      asking for it on the phone is the single most likely way
                      this fails, and the reason is invisible to the user. */}
                  <ThemedText style={[styles.note, styles.centered]}>
                    הקישור תקף רק במכשיר שממנו ביקשת אותו. הקוד עובד מכל מקום.
                  </ThemedText>
                </View>

                <View style={[styles.field, styles.codeField]}>
                  <TextInput
                    nativeID="one-time-code"
                    value={code}
                    onChangeText={onCodeChange}
                    placeholder={'0'.repeat(CODE_LENGTH)}
                    placeholderTextColor={Colors.flatTextHint}
                    style={[styles.input, styles.codeInput]}
                    accessibilityLabel="קוד התחברות"
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    autoComplete="one-time-code"
                    // Off, so nothing second-guesses a string of digits.
                    autoCorrect={false}
                    autoCapitalize="none"
                    spellCheck={false}
                    maxLength={CODE_LENGTH + 2}
                    editable={!verifying}
                  />
                </View>

                <Pressable
                  onPress={() => void verifyCode(phase.email, code)}
                  disabled={code.length !== CODE_LENGTH || verifying || !!session}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: code.length !== CODE_LENGTH, busy: verifying }}
                  style={({ pressed }) => [
                    styles.cta,
                    code.length !== CODE_LENGTH && !verifying && styles.ctaDisabled,
                    pressed && styles.ctaPressed,
                  ]}>
                  {verifying ? (
                    <ActivityIndicator color={Colors.onCta} />
                  ) : (
                    <ThemedText style={styles.ctaLabel}>כניסה</ThemedText>
                  )}
                </Pressable>

                {Platform.OS !== 'web' ? (
                  <Pressable
                    onPress={() => void openMailApp()}
                    accessibilityRole="button"
                    hitSlop={Spacing.two}
                    style={({ pressed }) => pressed && styles.pressed}>
                    <ThemedText style={styles.secondary}>פתח את אפליקציית המייל</ThemedText>
                  </Pressable>
                ) : null}

                <View style={styles.secondaryRow}>
                  {remaining > 0 ? (
                    <ThemedText
                      style={styles.secondaryMuted}
                      accessibilityLiveRegion="polite"
                      // Read out as a sentence, not as "zero colon twenty-five".
                      accessibilityLabel={`שליחה חוזרת תתאפשר בעוד ${Math.ceil(remaining / 1000)} שניות`}>
                      שליחה חוזרת בעוד {formatCountdown(remaining)}
                    </ThemedText>
                  ) : (
                    <Pressable
                      onPress={() => void sendLink(phase.email)}
                      accessibilityRole="button"
                      hitSlop={Spacing.two}
                      style={({ pressed }) => pressed && styles.pressed}>
                      <ThemedText style={styles.secondary}>שליחה חוזרת</ThemedText>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => setPhase({ kind: 'idle' })}
                    accessibilityRole="button"
                    hitSlop={Spacing.two}
                    style={({ pressed }) => pressed && styles.pressed}>
                    <ThemedText style={styles.secondary}>כתובת אחרת</ThemedText>
                  </Pressable>
                </View>

                {message ? (
                  <ThemedText style={[styles.note, styles.centered]}>{message}</ThemedText>
                ) : null}
              </View>
            ) : (
              <View style={styles.block}>
                <View style={styles.textGroup}>
                  <ThemedText style={styles.title}>התחברות</ThemedText>
                  <ThemedText style={styles.body}>נשלח לך קישור וקוד למייל. אין סיסמה לזכור.</ThemedText>
                </View>

                <View style={styles.field}>
                  <Ionicons name="mail-outline" size={20} color={Colors.flatTextSecondary} />
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    onSubmitEditing={submit}
                    placeholder="כתובת המייל שלך"
                    placeholderTextColor={Colors.flatTextHint}
                    style={[styles.input, styles.ltrField]}
                    accessibilityLabel="כתובת מייל"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="send"
                    editable={phase.kind !== 'sending'}
                  />
                </View>

                <Pressable
                  onPress={submit}
                  disabled={!canSend}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !canSend, busy: phase.kind === 'sending' }}
                  style={({ pressed }) => [
                    styles.cta,
                    // Full colour whenever it can be pressed; dimmed only
                    // while the address is not yet an address. Dimming
                    // rather than recolouring, so the disabled state needs
                    // no second colour pair to keep legible.
                    !canSend && phase.kind !== 'sending' && styles.ctaDisabled,
                    pressed && styles.ctaPressed,
                  ]}>
                  {phase.kind === 'sending' ? (
                    <ActivityIndicator color={Colors.onCta} />
                  ) : (
                    <ThemedText style={styles.ctaLabel}>שלח קישור וקוד</ThemedText>
                  )}
                </Pressable>

                {message ? (
                  <ThemedText style={[styles.note, styles.centered]}>{message}</ThemedText>
                ) : null}
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // A solid matte ground over the app's gradient; see the flat set in
    // `theme.ts`.
    backgroundColor: Colors.flatBackground,
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four - Spacing.one,
  },
  header: {
    // Leading edge under RTL, which is where a close control belongs.
    alignItems: 'flex-start',
    paddingTop: Spacing.two,
    paddingBottom: Spacing.four,
  },
  fill: {
    flex: 1,
  },
  scroll: {
    // Grows to the viewport so the block can centre in it, and scrolls
    // once the keyboard leaves less room than the block needs.
    flexGrow: 1,
    justifyContent: 'center',
    // Lifts the block a little above true centre, which is where the eye
    // expects the middle of a screen to be — the same as the signed-out
    // profile.
    paddingBottom: Spacing.six,
  },
  block: {
    gap: Spacing.four,
  },
  sentBlock: {
    alignItems: 'center',
    gap: Spacing.four,
  },
  textGroup: {
    alignSelf: 'stretch',
    gap: Spacing.two,
  },
  centered: {
    textAlign: 'center',
  },
  title: {
    fontSize: 26,
    lineHeight: 32,
    fontFamily: Fonts.bodyBold,
    color: Colors.text,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Fonts.body,
    color: Colors.flatTextSecondary,
  },
  email: {
    fontFamily: Fonts.bodyMedium,
    color: Colors.text,
  },
  note: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: Fonts.body,
    color: Colors.flatTextHint,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 50,
    backgroundColor: Colors.flatSurface,
    borderWidth: 1,
    borderColor: Colors.flatHairline,
    borderRadius: 12,
    paddingHorizontal: Spacing.three,
  },
  ltrField: {
    // The field holds an address, written left-to-right even on a
    // right-to-left screen. `auto` with an explicit `ltr` base rather than
    // `textAlign: 'left'`: RN mirrors left/right for text under an RTL
    // layout, so the literal left was rendering on the right. See
    // `themed-text.tsx` for the swap and where it comes from.
    textAlign: 'auto',
    writingDirection: 'ltr',
  },
  input: {
    flex: 1,
    alignSelf: 'stretch',
    color: Colors.text,
    fontSize: 16,
    // `TextInput` is not `ThemedText`, so it does not inherit the app's font
    // and would otherwise be the one control still in the system face.
    fontFamily: Fonts.body,
    // Android gives inputs extra vertical padding that no other text has,
    // which makes the row taller than the icon beside it.
    includeFontPadding: false,
    padding: 0,
  },
  codeField: {
    alignSelf: 'stretch',
  },
  codeInput: {
    // Digits read left to right on an RTL screen too; centred and spaced so
    // the six are easy to compare against the mail.
    textAlign: 'center',
    writingDirection: 'ltr',
    fontSize: 24,
    letterSpacing: 6,
    fontFamily: Fonts.bodyMedium,
    fontVariant: ['tabular-nums'],
  },
  cta: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: Radius.control,
    backgroundColor: Colors.cta,
  },
  ctaPressed: {
    opacity: 0.85,
  },
  ctaDisabled: {
    opacity: 0.4,
  },
  ctaLabel: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: Fonts.bodyBold,
    color: Colors.onCta,
  },
  secondaryRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.five,
    minHeight: 24,
  },
  secondary: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts.bodyMedium,
    color: Colors.text,
  },
  secondaryMuted: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts.body,
    color: Colors.flatTextHint,
    // Digits that change every second would otherwise shift the row.
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.6,
  },
});
