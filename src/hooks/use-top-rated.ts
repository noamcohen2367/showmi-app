import { useEffect, useState } from 'react';

import { fetchShowStandings } from '@/data/reviews';
import type { Show } from '@/types/show';

/** As long as the other Home rows. */
const ROW_SIZE = 10;

/**
 * The catalogue's best-reviewed shows that are still playing, best first.
 *
 * Empty until the ratings arrive, on failure, and while nobody has reviewed
 * anything — all of which the row answers by not drawing itself. Only real
 * reviews count: a show with none is not in the row at all, rather than
 * ranked on a made-up score.
 */
export function useTopRated(shows: Show[]): Show[] {
  const [ranked, setRanked] = useState<Show[]>([]);

  useEffect(() => {
    let cancelled = false;
    const byId = new Map(shows.map((show) => [show.id, show]));

    fetchShowStandings()
      .then((standings) => {
        if (cancelled) return;
        setRanked(
          standings
            .map((standing) => byId.get(standing.showId))
            .filter((show): show is Show => !!show && show.showtimes.length > 0)
            .slice(0, ROW_SIZE),
        );
      })
      .catch(() => {
        // Left empty. See the doc comment.
      });

    return () => {
      cancelled = true;
    };
  }, [shows]);

  return ranked;
}
