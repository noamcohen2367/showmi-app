/**
 * What to put in "מוצעים עבורך".
 *
 * The row used to be a plain rule — the shows with the most performances in
 * the next month — which is a reasonable thing to show a stranger and not a
 * suggestion for anybody in particular. This turns it into one, using only
 * signals the app already has on the device.
 *
 * Everything here is a pure function of its inputs. No dates read from the
 * clock, no network, no randomness, and every tie broken by name — so the
 * same inputs always produce the same row, and the whole thing can be run
 * and checked outside the app. For a feature whose output is impossible to
 * eyeball for correctness, being testable is most of what makes it
 * trustworthy.
 */

import type { Show } from '@/types/show';

/* ─────────────────────────────────────────────────────────────────────────
 * Signals
 * ───────────────────────────────────────────────────────────────────────── */

export type TasteSignal =
  /** They rated it. The strongest signal, and the only one that can be negative. */
  | { kind: 'reviewed'; showId: string; rating: number }
  /** They went. */
  | { kind: 'seen'; showId: string }
  /** They saved it to see. Intent, not yet experience. */
  | { kind: 'want'; showId: string }
  /** They opened it from search. Curiosity — weak, and often a dead end. */
  | { kind: 'opened'; showId: string }
  /** They typed it. Only counts when it names a category. */
  | { kind: 'query'; text: string };

/**
 * How much each signal moves the needle.
 *
 * The ordering is the argument, more than the exact numbers: a graded
 * opinion beats attendance, attendance beats intent, and intent beats a
 * glance. A rating maps to `rating - 3`, so 5★ is +2 and 1★ is **-2** —
 * disliking something has to push its genre down, or the row would
 * recommend more of what somebody has already told us they hated, which is
 * the single most obvious way a suggestion feels broken.
 *
 * A reviewed show is also a seen show, and both apply. Going to a thing says
 * something about your taste even when you disliked it; a 1★ review nets
 * 2 - 3 = -1 rather than a flat -3, which is the difference between "this
 * genre is not for me" and "I regret one evening".
 */
const WEIGHTS = {
  reviewed: 1.5,
  seen: 2,
  want: 1.5,
  opened: 0.5,
  query: 1,
} as const;

/**
 * How much a theatre counts relative to a genre.
 *
 * Halved, deliberately. Liking three comedies says something durable about
 * what you enjoy; seeing three shows at Habima may only say it is the one
 * near your house. It is a real signal, just a weaker one.
 */
const THEATER_WEIGHT = 0.5;

/** Below this many positively-scoring candidates, there is not enough to personalise. */
const MIN_PERSONAL_RESULTS = 3;

/**
 * The children's category, as the scraper spells it.
 *
 * A literal because that is all the app ever sees — the mapping lives in
 * `scraper/src/lib/categories.ts` and arrives here as plain text. If that
 * label is ever renamed, this silently stops matching, which is why the
 * consequence is stated where somebody renaming it might look.
 */
export const KIDS_CATEGORY = 'ילדים';

/** How much "you could actually go soon" is allowed to matter. Small: it is
 *  a tiebreak between things you'd like, never a reason to suggest one. */
const AVAILABILITY_WEIGHT = 0.1;

/** Performances in the window above which availability stops adding anything. */
const AVAILABILITY_SATURATION = 8;

export type Taste = {
  categories: Map<string, number>;
  theaters: Map<string, number>;
  /**
   * Shows not to suggest back.
   *
   * Seen and opened, but **not** saved. A show on the watchlist is one the
   * user has decided they want and not yet been to — so putting it in front
   * of them again is a reminder, which is the opposite of the redundancy
   * that keeping seen shows out avoids. It still counts toward taste either
   * way; this set is only about what the row may contain.
   */
  known: Set<string>;
};

/**
 * Turns a person's history into weights over genres and theatres.
 *
 * Signals naming a show the catalogue no longer has are ignored rather than
 * dropped loudly: a show can leave the catalogue between the watchlist being
 * written and this running, and that is not an error.
 */
export function buildTaste(shows: Show[], signals: readonly TasteSignal[]): Taste {
  const byId = new Map(shows.map((show) => [show.id, show]));
  // Every genre the catalogue actually uses, so a typed query can be checked
  // against the real list once rather than re-scanned per signal.
  const allCategories = new Set(shows.flatMap((show) => show.categories));
  const categories = new Map<string, number>();
  const theaters = new Map<string, number>();
  const known = new Set<string>();

  const add = (map: Map<string, number>, key: string, weight: number) => {
    map.set(key, (map.get(key) ?? 0) + weight);
  };

  for (const signal of signals) {
    if (signal.kind === 'query') {
      // A typed word only counts when it names a genre. Matching it against
      // show titles instead would make searching for one specific play look
      // like a preference for everything that shares a word with its name.
      const text = signal.text.trim();
      if (text && allCategories.has(text)) add(categories, text, WEIGHTS.query);
      continue;
    }

    // A saved show stays suggestable — see `known`. Everything else the
    // user has already dealt with does not.
    if (signal.kind !== 'want') known.add(signal.showId);

    const show = byId.get(signal.showId);
    if (!show) continue;

    const weight =
      signal.kind === 'reviewed'
        ? (signal.rating - 3) * WEIGHTS.reviewed
        : WEIGHTS[signal.kind];

    if (weight === 0) continue;

    for (const category of show.categories) add(categories, category, weight);
    add(theaters, show.theater.id, weight * THEATER_WEIGHT);
  }

  return { categories, theaters, known };
}

export type Suggestions = {
  shows: Show[];
  /**
   * Why these, in the user's language — or null when the row is the generic
   * rule rather than a suggestion.
   *
   * Shown under the heading. A recommendation nobody can account for is one
   * nobody can correct, and "because you saw comedies" is the difference
   * between a feature and a black box.
   */
  reason: string | null;
};

/**
 * Ranks what to suggest.
 *
 * `nowKey` and `untilKey` are passed in rather than read from the clock, so
 * this stays a pure function — the availability term depends on "soon", and
 * a function that decides what soon means cannot be tested.
 *
 * Returns `reason: null` when it falls back, which is not a failure: a brand
 * new account has told us nothing, and guessing from nothing would produce
 * exactly the arbitrary row this replaces.
 */
export function rankSuggestions({
  shows,
  taste,
  nowKey,
  untilKey,
  limit,
  fallback,
  excludedCategories,
}: {
  shows: Show[];
  taste: Taste;
  nowKey: string;
  untilKey: string;
  limit: number;
  /** What to show when there is not enough history. Already ranked. */
  fallback: Show[];
  /**
   * Genres this person should never be offered, whatever their history says.
   *
   * A hard exclusion rather than a negative weight, because it answers a
   * different question. Weights say "you seem to like this less"; this says
   * "do not put this in front of them at all" — and a weight can always be
   * outvoted by enough of another signal, which is not a thing that should
   * be able to happen here.
   */
  excludedCategories?: ReadonlySet<string>;
}): Suggestions {
  const allowed = (show: Show) =>
    !excludedCategories || !show.categories.some((category) => excludedCategories.has(category));

  // Normalised against the largest weight, so somebody with fifty signals
  // and somebody with three are scored on the same scale and the thresholds
  // below mean the same thing for both.
  const peak = Math.max(
    ...[...taste.categories.values(), ...taste.theaters.values()].map(Math.abs),
    0,
  );

  if (peak === 0) return { shows: fallback.filter(allowed).slice(0, limit), reason: null };

  const candidates = shows.filter(
    (show) =>
      allowed(show) &&
      // Nothing they have already seen or looked at. Saved shows do stay —
      // those are things they have chosen and not yet been to, so the row
      // is a reminder rather than a repetition.
      !taste.known.has(show.id) &&
      show.showtimes.some((showtime) => showtime.startsAt >= nowKey),
  );

  const scored = candidates
    .map((show) => {
      // Genre decides whether a show belongs in the row at all. Theatre and
      // availability only decide the order of the ones that do.
      //
      // That split is the whole design, and it was arrived at by watching
      // the alternatives fail. Folding availability into one score made
      // every candidate positive — a comedy fan was offered dramas because
      // the dramas had dates. Letting theatre qualify was subtler and just
      // as wrong: seeing one comedy at Habima pulled in every Habima drama,
      // under a heading that says "על סמך קומדיה". A row has to contain what
      // its reason claims, or the explanation is a decoration.
      let genre = 0;
      for (const category of show.categories) {
        genre += (taste.categories.get(category) ?? 0) / peak;
      }

      // `THEATER_WEIGHT` was already applied when the taste was built.
      const theater = (taste.theaters.get(show.theater.id) ?? 0) / peak;

      const soon = show.showtimes.filter(
        (showtime) => showtime.startsAt >= nowKey && showtime.startsAt < untilKey,
      ).length;
      const availability = AVAILABILITY_WEIGHT * Math.min(1, soon / AVAILABILITY_SATURATION);

      return { show, genre, score: genre + theater + availability };
    })
    // A show the history says nothing positive about does not become
    // suggestable by sharing a theatre or by having tickets left.
    //
    // One consequence worth stating: the scraper's category mapping is
    // deliberately conservative, so a good share of the catalogue carries no
    // category at all — and those shows can never appear here. They are not
    // lost (every other row still carries them), but widening the catalogue
    // mapping would widen this row too.
    .filter((entry) => entry.genre > 0)
    .sort((a, b) => b.score - a.score || a.show.name.localeCompare(b.show.name, 'he'));

  if (scored.length < MIN_PERSONAL_RESULTS) {
    // The fallback is filtered too. It is a different row from the one above
    // but it lands under the same heading, and an exclusion that only holds
    // while personalisation happens to be working is not an exclusion.
    return { shows: fallback.filter(allowed).slice(0, limit), reason: null };
  }

  return {
    shows: scored.slice(0, limit).map((entry) => entry.show),
    reason: describeTaste(taste),
  };
}

/**
 * Names the two genres the history leans on most.
 *
 * Only positive weights: "כי לא אהבת דרמה" is true, useful to the algorithm,
 * and not a sentence to put under a heading on someone's home screen.
 */
export function describeTaste(taste: Taste): string | null {
  const top = [...taste.categories.entries()]
    .filter(([, weight]) => weight > 0)
    .sort(([nameA, weightA], [nameB, weightB]) => weightB - weightA || nameA.localeCompare(nameB, 'he'))
    .slice(0, 2)
    .map(([name]) => name);

  if (top.length === 0) return null;
  return top.length === 1 ? `על סמך ${top[0]}` : `על סמך ${top[0]} ו${top[1]}`;
}

/**
 * Shows they have already seen that are still playing.
 *
 * The one place where suggesting something already watched is the point, so
 * it deliberately does not use `taste.known` — it is built from the seen
 * list alone. "Want to see" is excluded by construction: those were never
 * seen, and offering them here would just be the watchlist again.
 */
export function stillPlaying({
  shows,
  seenIds,
  nowKey,
  limit,
}: {
  shows: Show[];
  seenIds: readonly string[];
  nowKey: string;
  limit: number;
}): Show[] {
  const seen = new Set(seenIds);

  return shows
    .filter(
      (show) => seen.has(show.id) && show.showtimes.some((s) => s.startsAt >= nowKey),
    )
    .sort((a, b) => {
      // Soonest first: the whole row is "you could go again", and a date
      // three months out is a weaker version of that than one next week.
      const nextA = a.showtimes.find((s) => s.startsAt >= nowKey)?.startsAt ?? '9999';
      const nextB = b.showtimes.find((s) => s.startsAt >= nowKey)?.startsAt ?? '9999';
      return nextA.localeCompare(nextB) || a.name.localeCompare(b.name, 'he');
    })
    .slice(0, limit);
}
