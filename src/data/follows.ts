/**
 * Who follows whom.
 *
 * The `follows` table is readable by anyone — a follower count nobody can
 * read is not a count — and writable only by the follower themselves, which
 * RLS enforces rather than this file. See migration 0009.
 */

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

export async function unfollow(followerId: string, followeeId: string): Promise<void> {
  const { error } = await supabase
    .from('follows')
    .delete()
    .eq('follower_id', followerId)
    .eq('followee_id', followeeId);

  if (error) throw error;
}
