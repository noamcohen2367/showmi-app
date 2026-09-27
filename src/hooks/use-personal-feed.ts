import { useMemo } from 'react';

import {
  buildTaste,
  KIDS_CATEGORY,
  rankSuggestions,
  stillPlaying,
  type TasteSignal,
} from '@/data/recommendations';
import { useHomeFeed } from '@/hooks/use-home-feed';
import { useOwnReviews } from '@/hooks/use-own-reviews';
import { useProfile } from '@/hooks/use-profile';
import { useRecentSearches } from '@/hooks/use-recent-searches';
import { useWatchlist } from '@/hooks/use-watchlist';
import { ageOn, hidesKidsShows } from '@/utils/age';
import { addDays, todayKey } from '@/utils/date-filter';
import type { Show } from '@/types/show';

/** How many shows a home row holds. */
const ROW_SIZE = 8;

/** The window "you could go soon" means, for the availability tiebreak. */
const SOON_DAYS = 30;

export type PersonalFeed = {
  /** The suggestion row, personalised where there is enough history. */
  suggested: Show[];
  /** Why those, or null when the row fell back to the generic rule. */
  reason: string | null;
  /** Shows they have already seen that are still playing. */
  again: Show[];
};

/**
 * The parts of the Home screen that depend on who is looking.
 *
 * Kept out of `useHomeFeed` on purpose. That hook is shared, cached for ten
 * minutes and identical for everybody; this one is per-user and changes the
 * moment the watchlist does. Folding personalisation into the cached feed
 * would mean one user's suggestions could be served to the next.
 *
 * All the actual logic lives in `data/recommendations.ts` as pure functions.
 * This only gathers the signals and hands them over, which is what lets the
 * ranking be tested without a device.
 */
export function usePersonalFeed(): PersonalFeed {
  const feed = useHomeFeed();
  const watchlist = useWatchlist();
  const { profile } = useProfile();
  const { recent } = useRecentSearches();

  // Shared with the watchlist grid, which draws the same reviews as stars —
  // one cached request rather than one per surface. Empty while loading or
  // on failure, which costs the suggestions some accuracy and nothing else.
  const reviews = useOwnReviews();

  const signals = useMemo<TasteSignal[]>(
    () => [
      ...watchlist.seenIds.map((showId) => ({ kind: 'seen' as const, showId })),
      ...watchlist.wantIds.map((showId) => ({ kind: 'want' as const, showId })),
      ...[...reviews.values()].map(({ showId, rating }) => ({
        kind: 'reviewed' as const,
        showId,
        rating,
      })),
      ...recent.map((entry) =>
        entry.kind === 'show'
          ? { kind: 'opened' as const, showId: entry.id }
          : { kind: 'query' as const, text: entry.text },
      ),
    ],
    [watchlist.seenIds, watchlist.wantIds, reviews, recent],
  );

  return useMemo(() => {
    // Unpacked inside the memo rather than above it. Outside, the `[]` for a
    // feed that has not loaded is a fresh array every render, so the memo
    // would recompute the whole ranking on every pass and never actually
    // memoise anything.
    const shows = feed.status === 'ready' ? feed.feed.all : [];
    const fallback = feed.status === 'ready' ? feed.feed.suggested : [];

    // Read once per recomputation rather than per show, so every comparison
    // in one pass is made against the same "now".
    const nowKey = todayKey();
    const untilKey = addDays(nowKey, SOON_DAYS);

    // Recomputed here rather than memoised separately: it depends on today's
    // date, and a value that changes at midnight has no business being
    // cached against anything else.
    const excludedCategories = hidesKidsShows(ageOn(profile?.birthDate, new Date()))
      ? new Set([KIDS_CATEGORY])
      : undefined;

    const { shows: suggested, reason } = rankSuggestions({
      shows,
      taste: buildTaste(shows, signals),
      nowKey,
      untilKey,
      limit: ROW_SIZE,
      fallback,
      excludedCategories,
    });

    return {
      suggested,
      reason,
      again: stillPlaying({ shows, seenIds: watchlist.seenIds, nowKey, limit: ROW_SIZE }),
    };
  }, [feed, signals, watchlist.seenIds, profile?.birthDate]);
}
