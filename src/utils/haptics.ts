import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * The app's four haptic notes, named for what they mean rather than for how
 * strong they are.
 *
 * Going through one file rather than calling `expo-haptics` directly is what
 * keeps the vocabulary small. Given the raw API, every screen picks its own
 * intensity and the app ends up buzzing in five different ways for the same
 * kind of event — at which point the feedback stops carrying information and
 * becomes noise, which is worse than silence.
 *
 * Rules this holds to:
 *
 * - Feedback marks a *state change*, never a tap. A button that buzzes when
 *   pressed is telling you something you already know, since your own finger
 *   is what caused it.
 * - Anything that fails gets no haptic at all. A confirmation buzz followed
 *   by an error alert is actively misleading.
 * - Never on scroll, and never on anything that repeats freely.
 *
 * Every call is fire-and-forget and swallows its own errors: the taptic
 * engine is unavailable on a phone in low-power mode and absent entirely on
 * web, and none of that is a reason for a save to fail.
 */

/** Web has no haptics API at all, and Android's is coarser but present. */
const enabled = Platform.OS !== 'web';

function fire(run: () => Promise<void>) {
  if (!enabled) return;
  void run().catch(() => {
    // Deliberately empty. Haptics are the last thing that should break a
    // user action, and there is nothing useful to do about a silent engine.
  });
}

/**
 * A gesture has crossed the point where releasing would commit it.
 *
 * Fired *during* the drag, not after — it is the answer to "is this far
 * enough yet", which is a question the user is asking with their thumb
 * while they can still change their mind.
 */
export const crossedThreshold = () => fire(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));

/** Something was saved, marked, or otherwise committed. */
export const committed = () =>
  fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));

/** One of a set of options became the selected one. */
export const selected = () => fire(() => Haptics.selectionAsync());

/** A destructive or undoing action went through — unfollow, unsee, remove. */
export const undone = () => fire(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium));
