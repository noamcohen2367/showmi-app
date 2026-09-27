import { useCallback, useEffect, useState } from 'react';

import { fetchFollowCounts, type FollowCounts } from '@/data/follows';

/**
 * What the last completed fetch returned, and who it was about.
 *
 * The `userId` is stored *with* the counts rather than beside them, because
 * it is what makes a stale answer detectable: navigating from one profile to
 * another would otherwise show the first person's follower count under the
 * second person's name until the new request landed.
 */
type Loaded = { userId: string; counts: FollowCounts | null } | null;

/**
 * Follower and following counts for one person.
 *
 * Returns `undefined` for a count it does not have — not loaded yet, failed,
 * no user to count for, or an answer that belongs to somebody else — because
 * that is what `ProfileStats` renders as an em dash. A zero would be a claim,
 * and "0 followers" is the wrong thing to show under a profile that has
 * simply not finished loading.
 *
 * `refresh` exists for the follow button: tapping follow should move the
 * number it sits beside, and the number lives here.
 */
export function useFollowCounts(userId: string | null) {
  const [loaded, setLoaded] = useState<Loaded>(null);

  // Bumped by `refresh`. The effect owns every fetch, so re-running it is
  // the only way to ask again — which keeps cancellation in one place
  // instead of spread across a callback that can outlive its component.
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    (async () => {
      try {
        const counts = await fetchFollowCounts(userId);
        if (!cancelled) setLoaded({ userId, counts });
      } catch {
        // `counts: null` rather than a separate failure flag: to everything
        // downstream, "we could not find out" and "we have not found out
        // yet" produce the same em dash.
        if (!cancelled) setLoaded({ userId, counts: null });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userId, reloadToken]);

  // Derived, not stored. Whether the loaded counts are the ones being asked
  // for is a fact about values the render already has; keeping a separate
  // "is it stale" flag in state would mean setting it synchronously and
  // having two things that must agree.
  const current = loaded && loaded.userId === userId ? loaded.counts : null;

  const refresh = useCallback(() => setReloadToken((token) => token + 1), []);

  return {
    followers: current?.followers,
    following: current?.following,
    refresh,
  };
}
