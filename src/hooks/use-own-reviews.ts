import { useEffect, useState } from 'react';

import { fetchOwnMarks, type OwnMark } from '@/data/reviews';
import { useAuth } from '@/hooks/use-auth';

/**
 * What the signed-in user has written, by show id.
 *
 * Returns an empty map while signed out, while loading, and on failure. All
 * three mean the same thing to every caller — "nothing to draw" — and the
 * cards that read this degrade to exactly what they showed before reviews
 * existed, which is the right way for a decoration to fail.
 *
 * The request itself is shared and cached in `data/reviews.ts`, so mounting
 * this on two screens at once costs one round trip.
 */
export function useOwnReviews(): Map<string, OwnMark> {
  const { user } = useAuth();
  const [marks, setMarks] = useState<Map<string, OwnMark>>(new Map());

  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    (async () => {
      try {
        const rows = await fetchOwnMarks(userId);
        if (!cancelled) setMarks(new Map(rows.map((row) => [row.showId, row])));
      } catch {
        // Left as it was. See the doc comment: an empty map is the correct
        // failure mode here, and it is already the initial state.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  return marks;
}
