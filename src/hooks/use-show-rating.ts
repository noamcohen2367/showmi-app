import { useEffect, useState } from 'react';

import { fetchReviews, summarise, type ReviewSummary } from '@/data/reviews';

/**
 * A show's rating, for the head of its detail screen.
 *
 * Returns null until it is known, and on failure — both mean the same thing
 * to the caller, which draws nothing. A missing rating is a normal state
 * here: most shows have no reviews yet, and an empty star row would be a
 * worse answer than no row.
 *
 * The request is shared with the review list further down the same screen —
 * see the cache in `data/reviews.ts` — so this costs no extra round trip.
 */
export function useShowRating(showId: string): ReviewSummary | null {
  const [summary, setSummary] = useState<ReviewSummary | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const reviews = await fetchReviews(showId);
        if (!cancelled) setSummary(summarise(reviews));
      } catch {
        // Left null. See the doc comment.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [showId]);

  return summary;
}
