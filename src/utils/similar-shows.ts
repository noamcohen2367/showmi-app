import type { Show } from '@/types/show';

/** How many the row holds. */
const LIMIT = 10;

/** A shared genre is the strongest claim this data supports. */
const CATEGORY_WEIGHT = 3;

/** The same theatre is a weaker one — it may only mean the same part of town. */
const THEATER_WEIGHT = 1;

/**
 * Shows like this one.
 *
 * Deliberately not the recommender in `data/recommendations.ts`. That one
 * answers "what would *this person* like", from their own history; this
 * answers "what is like *this show*", from the show alone. They would give
 * different answers to the same user, and the difference is the point — a
 * row at the foot of a show is about the show you are looking at, not about
 * you.
 *
 * Scored on what the catalogue actually has: shared genres, then the same
 * theatre. No text similarity on names or synopses — two productions of the
 * same play share a title, and nothing else in this data does.
 *
 * Pure, and `nowKey` is passed in rather than read from the clock, so it can
 * be tested.
 */
export function similarShows({
  show,
  all,
  nowKey,
  limit = LIMIT,
}: {
  show: Show;
  all: Show[];
  nowKey: string;
  limit?: number;
}): Show[] {
  const categories = new Set(show.categories);

  return all
    .filter(
      (other) =>
        other.id !== show.id &&
        // Only things you could still go to. A row of finished runs under a
        // show is a list of things you have missed.
        other.showtimes.some((showtime) => showtime.startsAt >= nowKey),
    )
    .map((other) => {
      const shared = other.categories.filter((category) => categories.has(category)).length;
      const sameTheater = other.theater.id === show.theater.id ? 1 : 0;
      return { show: other, score: shared * CATEGORY_WEIGHT + sameTheater * THEATER_WEIGHT };
    })
    // Nothing in common is not "similar". A row padded out to ten with
    // whatever was left would be the arbitrary list this exists instead of.
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.show.name.localeCompare(b.show.name, 'he'))
    .slice(0, limit)
    .map((entry) => entry.show);
}
