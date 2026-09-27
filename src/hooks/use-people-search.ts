import { useEffect, useState } from 'react';

import { searchProfiles, type PublicProfile } from '@/data/profile';

/** Below this the query matches most of the database and means nothing. */
export const MIN_PEOPLE_QUERY = 2;

/**
 * How long to wait after the last keystroke before asking the server.
 *
 * Long enough that typing a name is one request rather than eight, short
 * enough that it still feels like it is keeping up.
 */
const DEBOUNCE_MS = 300;

export type PeopleSearch =
  /** Nothing typed yet, or too little to be worth asking about. */
  | { phase: 'idle' }
  | { phase: 'searching' }
  | { phase: 'ready'; results: PublicProfile[] }
  | { phase: 'failed' };

/**
 * Finding people by name or username, as you type.
 *
 * Only profiles their owners have opened are searchable, which makes an
 * empty result ambiguous by design — the person may not exist, or may
 * simply not have opened their profile. Whatever renders this has to say so
 * rather than assert the first, because asserting it would turn the search
 * box into a way to test which usernames are taken.
 */
export function usePeopleSearch(query: string): PeopleSearch {
  const trimmed = query.trim();
  const tooShort = trimmed.length < MIN_PEOPLE_QUERY;

  const [state, setState] = useState<PeopleSearch>({ phase: 'idle' });

  useEffect(() => {
    if (tooShort) return;

    let cancelled = false;
    // Debounced rather than fired per keystroke: without this, typing a
    // six-letter name is six round trips whose answers can arrive out of
    // order, and the list ends up showing the results for a prefix.
    const timer = setTimeout(async () => {
      setState({ phase: 'searching' });
      try {
        const results = await searchProfiles(trimmed);
        if (!cancelled) setState({ phase: 'ready', results });
      } catch {
        if (!cancelled) setState({ phase: 'failed' });
      }
    }, DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed, tooShort]);

  // Derived, not stored: "the query is too short" is a fact about the input
  // this render already has. Keeping it in state would mean setting it
  // synchronously inside the effect — both a lint error here and an extra
  // render for something already known.
  return tooShort ? { phase: 'idle' } : state;
}
