/**
 * Who follows whom.
 *
 * The `follows` table is readable by anyone — a follower count nobody can
 * read is not a count — and writable only by the follower themselves, which
 * RLS enforces rather than this file. See migration 0009.
 */

import { fetchProfilesByIds, type PublicProfile } from './profile';
import { supabase } from './supabase';

export type FollowCounts = {
  followers: number;
  following: number;
};

/**
 * How many follow this person, and how many they follow.
 *
 * Two `head` requests rather than fetching the rows and measuring them: the
 * screen shows a number, and a profile with two thousand followers should
 * not send two thousand uuids over a phone connection to display "2,000".
 * `count: 'exact'` asks Postgres to do the counting.
 */
export async function fetchFollowCounts(userId: string): Promise<FollowCounts> {
  const [followers, following] = await Promise.all([
    supabase
      .from('follows')
      .select('follower_id', { count: 'exact', head: true })
      .eq('followee_id', userId),
    supabase
      .from('follows')
      .select('followee_id', { count: 'exact', head: true })
      .eq('follower_id', userId),
  ]);

  if (followers.error) throw followers.error;
  if (following.error) throw following.error;

  return { followers: followers.count ?? 0, following: following.count ?? 0 };
}

/** Whether `followerId` currently follows `followeeId`. */
export async function isFollowing(followerId: string, followeeId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('follows')
    .select('followee_id')
    .eq('follower_id', followerId)
    .eq('followee_id', followeeId)
    .maybeSingle();

  if (error) throw error;
  return data !== null;
}

/**
 * Starts following somebody.
 *
 * `upsert` rather than `insert` so that following twice — two taps, or a tap
 * that succeeded on a request the phone never heard the answer to — is not a
 * duplicate-key error shown to a user who did nothing wrong. The primary key
 * makes the second write a no-op.
 */
export async function follow(followerId: string, followeeId: string): Promise<void> {
  const { error } = await supabase
    .from('follows')
    .upsert({ follower_id: followerId, followee_id: followeeId }, { onConflict: 'follower_id,followee_id' });

  if (error) throw error;
}

/**
 * Who follows this person, or who they follow.
 *
 * Two steps rather than a join, and the reason matters: `follows` holds user
 * ids, and the only table a stranger may read names from is the
 * `public_profiles` view. PostgREST cannot join a table to a view without a
 * declared relationship, so the ids come back first and the names second.
 *
 * **Not everyone who follows you can be named.** A follower whose own
 * profile is closed is not in that view, so they are counted but cannot be
 * listed — which is correct, since a closed profile is exactly a request not
 * to be listed. The result says how many were hidden that way, so the screen
 * can account for the gap rather than appear to have lost people.
 */
export async function fetchFollowList(
  userId: string,
  direction: 'followers' | 'following',
): Promise<{ people: PublicProfile[]; hidden: number }> {
  const [selectColumn, matchColumn] =
    direction === 'followers'
      ? (['follower_id', 'followee_id'] as const)
      : (['followee_id', 'follower_id'] as const);

  const { data, error } = await supabase
    .from('follows')
    .select(selectColumn)
    .eq(matchColumn, userId)
    // Newest first: the interesting end of a follower list is the recent end.
    .order('created_at', { ascending: false });

  if (error) throw error;

  const ids = ((data ?? []) as Record<string, string>[]).map((row) => row[selectColumn]);
  if (ids.length === 0) return { people: [], hidden: 0 };

  const people = await fetchProfilesByIds(ids);

  // Restored to the order the ids came back in. `in` does not preserve it,
  // and a list that claims to be newest-first has to actually be.
  const byId = new Map(people.map((person) => [person.id, person]));
  const ordered = ids.map((id) => byId.get(id)).filter((p): p is PublicProfile => !!p);

  return { people: ordered, hidden: ids.length - ordered.length };
}

export async function unfollow(followerId: string, followeeId: string): Promise<void> {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('followee_id', followeeId);

  if (error) throw error;
}
