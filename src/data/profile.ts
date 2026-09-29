/**
 * The signed-in user's own profile row.
 *
 * Separate from `shows.ts`, which reads the public catalogue with a bare
 * `apikey` and needs no session — everything here is scoped to `auth.uid()`
 * by row-level security and goes through the authenticated client.
 */

import { supabase } from './supabase';
import type { SeenOn } from './watchlist-backend';

/** The longest a bio may be. Mirrors the database's own check, so the form
 *  can say so before the server refuses it. */
export const BIO_MAX = 160;

export type Profile = {
  id: string;
  fullName: string | null;
  username: string | null;
  bio: string | null;
  imageUrl: string | null;
  phone: string | null;
  region: string | null;
  /** ISO `YYYY-MM-DD`. */
  birthDate: string | null;
  isPublic: boolean;
  /**
   * Whether an open profile also shows what this person *plans* to see.
   *
   * Separate from `isPublic` on purpose — see migration 0009. Publishing
   * what you have watched is a different act from publishing where you will
   * be next Thursday, and one switch cannot mean both.
   */
  wantsArePublic: boolean;
};

/** The columns the app reads. Never `*`: the row also holds `role`, `level`
 *  and `total_purchases`, which are the system's to write and nothing here
 *  should imply otherwise by fetching them. */
const COLUMNS =
  'id, full_name, username, bio, profile_image_url, phone, preferred_location, birth_date, is_public, wants_are_public';

type ProfileRow = {
  id: string;
  full_name: string | null;
  username: string | null;
  bio: string | null;
  profile_image_url: string | null;
  phone: string | null;
  preferred_location: string | null;
  birth_date: string | null;
  is_public: boolean;
  wants_are_public: boolean;
};

const toProfile = (row: ProfileRow): Profile => ({
  id: row.id,
  fullName: row.full_name,
  username: row.username,
  bio: row.bio,
  imageUrl: row.profile_image_url,
  phone: row.phone,
  region: row.preferred_location,
  birthDate: row.birth_date,
  isPublic: row.is_public,
  wantsArePublic: row.wants_are_public,
});

export async function fetchOwnProfile(): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select(COLUMNS).maybeSingle();
  if (error) throw error;
  return data ? toProfile(data as ProfileRow) : null;
}

export type ProfileEdits = {
  fullName: string;
  username: string;
  bio?: string;
  /** Already uploaded; this is the public URL to record. */
  imageUrl?: string;
  phone?: string;
  region?: string;
  birthDate?: string;
  /**
   * Whether strangers may see this profile and the shows on it.
   *
   * Optional here because the sign-up screen does not ask — everything
   * starts closed, and leaving it out means "don't change it" rather than
   * "close it", so saving a name can never quietly un-share a profile.
   */
  isPublic?: boolean;
  /** Whether an open profile also shows plans. Optional for the same reason. */
  wantsArePublic?: boolean;
};

export async function saveOwnProfile(userId: string, edits: ProfileEdits): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: edits.fullName,
      // Lowercased here as well as validated in the form, because this is the
      // last point before the database — where a mixed-case name would be
      // rejected by the format constraint rather than silently stored.
      username: edits.username.toLowerCase(),
      bio: edits.bio?.trim() || null,
      // Spread, not defaulted: an absent url means "leave it alone", so
      // saving a name never silently removes a picture.
      ...(edits.imageUrl === undefined ? {} : { profile_image_url: edits.imageUrl }),
      phone: edits.phone ?? null,
      preferred_location: edits.region ?? null,
      birth_date: edits.birthDate ?? null,
      // Spread rather than defaulted: an absent switch must leave its column
      // alone. Writing `false` would mean that saving a name change from a
      // screen with no privacy controls silently closes a profile the user
      // had opened — which is the kind of bug nobody reports, because it
      // looks like nothing happened.
      ...(edits.isPublic === undefined ? {} : { is_public: edits.isPublic }),
      ...(edits.wantsArePublic === undefined
        ? {}
        : { wants_are_public: edits.wantsArePublic }),
    })
    .eq('id', userId);

  if (error) throw error;
}

/**
 * Whether a username is free.
 *
 * Asked against `public_profiles`, not `profiles`: the real table is readable
 * only to its owner, so a check there would report every taken name as
 * available. The view is public by design.
 *
 * That view only lists profiles whose owner made them public, so this cannot
 * see a name held by somebody with a closed profile. The unique index is what
 * actually decides — this only spares the user from discovering a clash after
 * filling in the rest of the form. `saveOwnProfile` still has to handle the
 * duplicate-key error.
 */
export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('public_profiles')
    .select('id')
    .eq('username', username.toLowerCase())
    .maybeSingle();

  if (error) throw error;
  return data === null;
}

/** Postgres's unique-violation code, which is how a taken username really arrives. */
export const UNIQUE_VIOLATION = '23505';

/* ─────────────────────────────────────────────────────────────────────────
 * Somebody else's profile
 * ───────────────────────────────────────────────────────────────────────── */

export type PublicProfile = {
  id: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  imageUrl: string | null;
};

/** Every column the public view actually has. There is no `*` here for the
 *  same reason there is none above: the list is the contract. */
const PUBLIC_COLUMNS = 'id, username, full_name, bio, profile_image_url';

type PublicRow = {
  id: string;
  username: string;
  full_name: string | null;
  bio: string | null;
  profile_image_url: string | null;
};

const toPublicProfile = (row: PublicRow): PublicProfile => ({
  id: row.id,
  username: row.username,
  fullName: row.full_name,
  bio: row.bio,
  imageUrl: row.profile_image_url,
});

/**
 * Looks up a profile by username.
 *
 * Reads `public_profiles`, which is a view over four columns and nothing
 * else — there is no email or phone number in it to leak, by construction
 * rather than by policy, and not even the privacy switches themselves. It
 * also only lists profiles whose owner opened them, so a closed profile is
 * indistinguishable from one that does not exist. That is the intended
 * answer: "no such person" reveals less than "there is someone here but you
 * may not look".
 */
export async function fetchPublicProfile(username: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase
    .from('public_profiles')
    .select(PUBLIC_COLUMNS)
    .eq('username', username.toLowerCase())
    .maybeSingle();

  if (error) throw error;
  return data ? toPublicProfile(data as PublicRow) : null;
}

/**
 * Finds people by username or name.
 *
 * Searches `public_profiles`, so somebody who has not opened their profile
 * is simply not findable — which is the whole meaning of the switch.
 *
 * Capped, and not paginated. A result list long enough to need paging is a
 * list nobody is reading; somebody looking for a person either sees them in
 * the first handful or types more.
 */
export async function searchProfiles(query: string, limit = 20): Promise<PublicProfile[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // `%` and `_` are wildcards to `ilike`, so a user typing either would
  // otherwise be running a pattern rather than a search.
  const escaped = trimmed.replace(/[%_]/g, (char) => `\\${char}`);

  const { data, error } = await supabase
    .from('public_profiles')
    .select(PUBLIC_COLUMNS)
    .or(`username.ilike.%${escaped}%,full_name.ilike.%${escaped}%`)
    .limit(limit);

  if (error) throw error;

  return ((data ?? []) as PublicRow[]).map(toPublicProfile);
}

/**
 * Public profiles for a set of user ids.
 *
 * Silently returns fewer than asked for when some of those people keep their
 * profile closed — they are simply not in the view. Every caller has to
 * treat a short result as normal rather than as a failure.
 */
export async function fetchProfilesByIds(userIds: string[]): Promise<PublicProfile[]> {
  if (userIds.length === 0) return [];

  const { data, error } = await supabase
    .from('public_profiles')
    .select(PUBLIC_COLUMNS)
    .in('id', userIds);

  if (error) throw error;
  return ((data ?? []) as PublicRow[]).map(toPublicProfile);
}

/**
 * Usernames for a set of user ids, for linking review authors to profiles.
 *
 * A review stores its author's *display name*, which is not addressable —
 * and deliberately so, since it has to survive whether or not that person's
 * profile is open. This resolves the ids that do have an open profile; the
 * rest simply render as unlinked text, which is the correct outcome rather
 * than a missing one.
 */
export async function fetchUsernamesFor(userIds: string[]): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();

  const { data, error } = await supabase
    .from('public_profiles')
    .select('id, username')
    .in('id', userIds);

  if (error) throw error;

  return new Map(
    ((data ?? []) as { id: string; username: string }[]).map((row) => [row.id, row.username]),
  );
}

export type PublicEntries = {
  /** Catalogue show ids, to be resolved against the feed every screen uses. */
  showIds: string[];
  custom: { id: string; name: string; location?: string; seenOn?: SeenOn }[];
};

export type PublicWatchlist = {
  seen: PublicEntries;
  /**
   * What they plan to see — empty unless they turned that on separately.
   *
   * Empty is the *only* signal, and that is deliberate: `wants_are_public`
   * is not in the public view, so there is nothing here that can distinguish
   * "they have no plans saved" from "they keep their plans to themselves".
   * A stranger should not be able to tell those apart.
   */
  want: PublicEntries;
};

type WatchlistRow = {
  entry_id: string;
  status: 'seen' | 'want';
  show_id: string | null;
  custom_name: string | null;
  custom_location: string | null;
  seen_on: string | null;
  seen_on_precision: 'year' | 'day' | null;
};

const group = (rows: WatchlistRow[]): PublicEntries => ({
  showIds: rows.filter((r) => r.show_id).map((r) => r.show_id as string),
  custom: rows
    .filter((r) => r.custom_name)
    .map((r) => ({
      id: r.entry_id,
      name: r.custom_name as string,
      ...(r.custom_location ? { location: r.custom_location } : {}),
      ...(r.seen_on && r.seen_on_precision
        ? { seenOn: { date: r.seen_on, precision: r.seen_on_precision } }
        : {}),
    })),
});

/**
 * What one person has watched, and — if they allow it — what they plan to.
 *
 * This used to filter `status = 'seen'` in the query, back when the policy
 * allowed nothing else and stating it made the code say what it meant. Since
 * 0009 the policy is the thing that decides, per person, so filtering here
 * would override a choice the user made rather than restate it.
 *
 * Which means nothing in the app needs to read the switch: rows a person
 * does not publish never arrive. The server is the only place that knows,
 * which is the only place that can be trusted to.
 */
export async function fetchPublicWatchlist(userId: string): Promise<PublicWatchlist> {
  const { data, error } = await supabase
    .from('watchlist')
    .select('entry_id, status, show_id, custom_name, custom_location, seen_on, seen_on_precision')
    .eq('user_id', userId);

  if (error) throw error;

  const rows = (data ?? []) as WatchlistRow[];

  return {
    seen: group(rows.filter((r) => r.status === 'seen')),
    want: group(rows.filter((r) => r.status === 'want')),
  };
}
