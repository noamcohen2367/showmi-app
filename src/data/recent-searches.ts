/**
 * The Search screen's "אחרונים" list.
 *
 * Module-level rather than component state, so the list survives switching
 * tabs and coming back — which is the only thing that makes it useful at all.
 *
 * It does NOT survive closing the app. Same limitation and same reason as
 * the watchlist's in-memory backend: nothing above this module knows where
 * the list lives, so this file is the single seam to replace when it should
 * persist.
 */

/**
 * How many entries are kept in total. Older ones fall off the end.
 *
 * Far more than the search screen shows, because the two numbers answer
 * different questions: the screen shows the handful you are likely to want
 * right now, while the history screen is where you go to find the thing you
 * looked at last week. Keeping only what fits on screen would make that
 * second screen pointless.
 */
const MAX_RECENT = 30;

/**
 * How many the search screen itself lists before offering the full history.
 *
 * Five, because the list sits above the category grid and every row past
 * that pushes the grid below the fold — at which point the screen's two
 * halves are competing rather than cooperating.
 */
export const VISIBLE_RECENT = 5;

/**
 * One row in the list.
 *
 * Two kinds, because there are two different things a person does with a
 * search and both are worth coming back to. A *query* is a search worth
 * running again — "קומדיה" finds different shows next month. A *show* is a
 * specific thing you looked at, and coming back to it should open it rather
 * than make you search for it a second time.
 *
 * It used to hold only queries, and only recorded them when search mode was
 * left deliberately — so the most common path through the screen, typing a
 * name and tapping the result, recorded nothing at all and the list looked
 * permanently broken.
 */
export type RecentEntry =
  | { kind: 'query'; text: string }
  | { kind: 'show'; id: string; name: string };

/**
 * What makes two entries "the same" for de-duplication.
 *
 * Prefixed by kind so a show called "מחר" and the typed query "מחר" are two
 * separate rows — they do different things when tapped, and collapsing them
 * would make one of those behaviours unreachable.
 */
const keyOf = (entry: RecentEntry) =>
  entry.kind === 'query' ? `q:${entry.text}` : `s:${entry.id}`;

let recent: readonly RecentEntry[] = [];

type Listener = () => void;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function getRecentSearches(): readonly RecentEntry[] {
  return recent;
}

/**
 * Puts an entry at the top of the list.
 *
 * Something already in the list moves up rather than appearing twice — a
 * recents list holding the same term three times is worse than useless, it
 * is actively in the way.
 */
function record(entry: RecentEntry) {
  const key = keyOf(entry);
  const withoutDuplicate = recent.filter((existing) => keyOf(existing) !== key);
  const next = [entry, ...withoutDuplicate].slice(0, MAX_RECENT);

  // Bail before notifying if nothing actually moved, so repeating an action
  // does not re-render every subscriber for no reason.
  if (
    next.length === recent.length &&
    next.every((value, i) => keyOf(value) === keyOf(recent[i]))
  ) {
    return;
  }

  recent = next;
  emit();
}

/** A search worth running again. */
export function recordQuery(rawQuery: string) {
  const text = rawQuery.trim();
  if (!text) return;
  record({ kind: 'query', text });
}

/** A show the user actually opened from search results. */
export function recordShow(id: string, name: string) {
  if (!id || !name) return;
  record({ kind: 'show', id, name });
}

export function clearRecentSearches() {
  if (recent.length === 0) return;
  recent = [];
  emit();
}

/** Subscribes to changes; returns the unsubscribe function. */
export function subscribeToRecentSearches(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
