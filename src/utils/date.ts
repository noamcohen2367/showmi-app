/**
 * Hebrew-locale date/time formatting for showtimes. Kept in one place so
 * every screen that displays a `Showtime` (Home cards now; the show-detail
 * screen and its date picker later) formats it identically.
 */

const weekdayDayMonth = new Intl.DateTimeFormat('he-IL', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const timeOnly = new Intl.DateTimeFormat('he-IL', {
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Wraps a run so the text around it cannot reorder it.
 *
 * U+2068 FIRST STRONG ISOLATE and U+2069 POP DIRECTIONAL ISOLATE. The
 * characters between them are laid out as one unit whose direction is
 * decided by its own first strong character, and — this is the part that
 * matters — the *surrounding* text resolves as if the whole run were a
 * single neutral object.
 *
 * Without it, bidi resolution is done over the concatenated string, so what
 * a fragment looks like depends on what happens to sit next to it. A time
 * at the end of a Hebrew line, a Latin venue name before a year: each is
 * fine alone and can move once joined. Isolating at the seam is cheaper
 * than reasoning about every combination, and it is what these codepoints
 * exist for.
 *
 * Invisible in the output, so it is safe in any string that is displayed.
 * It is *not* safe in one that will be compared, stored or sent anywhere —
 * only format for display with this.
 */
export function isolate(text: string): string {
  return `\u2068${text}\u2069`;
}

/** e.g. "יום ג׳, 17 בספט׳ · 20:00" */
export function formatShowtime(iso: string): string {
  const date = new Date(iso);
  // The date and the time are isolated separately: both are runs of digits
  // and punctuation whose neighbours would otherwise decide their layout.
  return `${isolate(weekdayDayMonth.format(date))} · ${isolate(timeOnly.format(date))}`;
}

const compactDate = new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'numeric' });
const narrowWeekday = new Intl.DateTimeFormat('he-IL', { weekday: 'narrow' });

/**
 * e.g. "א׳ 17.9 · 20:00" — for places with no room for the long form, where
 * it would otherwise wrap across three lines.
 */
export function formatShowtimeCompact(iso: string): string {
  const date = new Date(iso);
  // `narrow` already carries the geresh: "א׳".
  return `${isolate(`${narrowWeekday.format(date)} ${compactDate.format(date)}`)} · ${isolate(timeOnly.format(date))}`;
}

/** The next showtime that hasn't happened yet, or `undefined` if none. */
export function nextUpcomingShowtime<T extends { startsAt: string }>(showtimes: readonly T[]): T | undefined {
  const now = Date.now();
  return showtimes.find((showtime) => new Date(showtime.startsAt).getTime() >= now) ?? showtimes[0];
}
