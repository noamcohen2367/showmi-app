/**
 * Age, from a stored birth date.
 *
 * `birthDate` is the `YYYY-MM-DD` string `profiles.birth_date` holds, and
 * `today` is passed in rather than read from the clock so the boundaries —
 * the day before a birthday and the day of it — can actually be tested.
 *
 * Returns null for a missing or unparseable date. Callers must treat that as
 * "unknown", never as a number: the field is optional, and an account that
 * declined to give a birthday must not be treated as though it gave one.
 */
export function ageOn(birthDate: string | null | undefined, today: Date): number | null {
  if (!birthDate) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate.trim());
  if (!match) return null;

  const [, year, month, day] = match.map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  let age = today.getFullYear() - year;

  // Compared as month-then-day rather than by subtracting dates, which is
  // what keeps leap years and a 29 February birthday from drifting by a day.
  const hadBirthday =
    today.getMonth() + 1 > month || (today.getMonth() + 1 === month && today.getDate() >= day);
  if (!hadBirthday) age -= 1;

  return age >= 0 && age < 130 ? age : null;
}

/**
 * The band Noam asked to keep children's shows away from.
 *
 * Inclusive at both ends. Deliberately a band rather than "adults": someone
 * of 35 may well have children and be looking for exactly those shows, and
 * someone of 15 may be one. The people least likely to want a children's
 * show suggested to them are the ones past being the audience and not yet
 * bringing one.
 */
const KIDS_HIDDEN_FROM = 17;
const KIDS_HIDDEN_TO = 29;

/**
 * Whether children's shows should be kept out of this person's suggestions.
 *
 * False when the age is unknown, which is the safe direction: an unfiltered
 * row shows somebody a play they will scroll past, while filtering on a
 * guess would hide shows from a parent who simply never filled in a
 * birthday.
 */
export function hidesKidsShows(age: number | null): boolean {
  return age !== null && age >= KIDS_HIDDEN_FROM && age <= KIDS_HIDDEN_TO;
}
