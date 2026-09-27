-- showmi: following people, a line about yourself, and a second switch.
--
-- Run AFTER 0008. This is what the new profile design needs and the database
-- does not have: a bio to put under a name, and a follow graph to put numbers
-- beside it. Until it runs, those cells on the profile render an em dash
-- rather than a zero — "0 followers" would be a claim, and a false one.
--
-- It also revisits a decision 0006 made. That migration kept "want to see"
-- private even on an open profile, on the grounds that a plan to be
-- somewhere on a given evening is a different kind of fact from a record of
-- having been. That reasoning still holds, so rather than reversing it this
-- puts it behind its own switch, defaulting closed: publishing what you have
-- watched no longer implies publishing what you are about to do, and
-- anyone who wants both can say so.
--
-- The whole file is one transaction. Postgres applies DDL transactionally,
-- and two statements here drop something before recreating it — the public
-- view, to give it a column, and 0006's watchlist policy, to replace it.
-- Neither drops data, but an error in between would leave the view simply
-- gone, and every username lookup in the app with it. Inside a transaction
-- there is no in-between: it all applies, or none of it does.

begin;

-- ---------------------------------------------------------------------------
-- 1. Bio
-- ---------------------------------------------------------------------------

alter table public.profiles add column bio text;

-- Capped in the database, not only in the form. A field with no ceiling is
-- somewhere to paste a novel, and the profile design has room for two lines.
alter table public.profiles add constraint profiles_bio_length check (
  bio is null or length(bio) <= 160
);

-- ---------------------------------------------------------------------------
-- 2. The second switch
-- ---------------------------------------------------------------------------

-- Whether an open profile also shows what its owner *plans* to see.
--
-- Separate from `is_public` and defaulting false, including for every
-- account that already opened its profile. Somebody who agreed to publish
-- what they have watched has not agreed to publish where they will be next
-- Thursday, and a default of true would agree on their behalf.
alter table public.profiles
  add column wants_are_public boolean not null default false;

-- 0003 replaced the blanket UPDATE grant with an explicit column list, to
-- close a path where a user could set their own `role` to 'admin'. That list
-- is now the only way a column becomes writable, and it has to be restated in
-- full — granting `bio` alone would not add to the list, it would be the
-- list. Forgetting this is exactly what made `username` unwritable after
-- 0003, which 0007 then had to fix.
grant update (
  full_name,
  username,
  bio,
  phone,
  preferred_location,
  birth_date,
  is_public,
  wants_are_public,
  language,
  profile_image_url
) on public.profiles to authenticated;

-- Still absent, and still on purpose: `role`, `theater_id`, `level` and
-- `total_purchases` are things the system awards, and `email` belongs to the
-- auth schema rather than to the user's own editing.

-- The public view has to be recreated to gain a column; `create or replace
-- view` cannot add one. Dropping it also drops the grant, so that is restated
-- below — and the view keeps `security_invoker = false` for the reason 0006
-- gives at length: it runs as its owner, which is what lets it show rows
-- belonging to other people at all.
drop view public.public_profiles;

create view public.public_profiles
with (security_invoker = false) as
select id, username, full_name, bio
from public.profiles
where is_public and username is not null;

grant select on public.public_profiles to anon, authenticated;

-- `wants_are_public` is deliberately NOT in the view. It is a setting, not a
-- fact about the person, and a stranger learns its value by whether the
-- plans are there — not by reading the flag.

-- ---------------------------------------------------------------------------
-- 3. What the second switch opens
-- ---------------------------------------------------------------------------

/**
 * Whether this person publishes their plans as well as their history.
 *
 * `security definer` for the same reason `profile_is_public` is, and it is
 * not a shortcut: a policy's subquery runs as the *querying* user, who
 * cannot read anybody else's `profiles` row — so the check would come back
 * false for every stranger and the feature would silently never work.
 *
 * It re-checks `is_public` rather than trusting the caller to have done it.
 * The policy below ANDs both, so this is belt and braces — but a function
 * that can answer "yes, show their plans" about a *closed* profile is one
 * copy-paste away from being the bug that publishes them.
 */
create function public.profile_shows_wants(profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select is_public and wants_are_public from public.profiles where id = profile_id),
    false
  )
$$;

-- Replaces 0006's seen-only policy. Dropped and recreated rather than
-- altered: a policy's `using` clause is the whole of what it permits, and
-- editing it in place makes the diff unreadable to whoever audits this next.
drop policy "read public seen lists" on public.watchlist;

create policy "read public watchlists" on public.watchlist
  for select to anon, authenticated
  using (
    public.profile_is_public(user_id)
    and (status = 'seen' or public.profile_shows_wants(user_id))
  );

-- ---------------------------------------------------------------------------
-- 4. Follows
-- ---------------------------------------------------------------------------

create table public.follows (
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (follower_id, followee_id),

  -- A self-follow is not a thing a user can mean, and without this it would
  -- quietly inflate their own follower count by one.
  constraint follows_not_self check (follower_id <> followee_id)
);

-- The primary key already indexes `(follower_id, ...)`, which answers "who
-- does this person follow". The reverse question — "who follows them", the
-- number actually shown on a profile — has no index without this one.
create index follows_followee_idx on public.follows (followee_id);

alter table public.follows enable row level security;

-- Three separate policies rather than one `for all`. A single policy has to
-- serve as both `using` and `with check`, which means the rule that decides
-- what you may *read* is the same one that decides what you may *write* —
-- and here those differ sharply: counts are public, but only you may add or
-- remove your own follows.

-- Anyone may read the graph. It is what the follower counts are computed
-- from, and a count nobody can read is not a count. Note this exposes who
-- follows whom, including for closed profiles — the same as every other
-- social product, and the reason a follow is not a private act.
create policy "follows are public" on public.follows
  for select to anon, authenticated
  using (true);

create policy "follow as yourself" on public.follows
  for insert to authenticated
  with check (auth.uid() = follower_id);

create policy "unfollow your own" on public.follows
  for delete to authenticated
  using (auth.uid() = follower_id);

-- No update policy, deliberately: a follow has nothing to change. It exists
-- or it does not, and "unfollow then follow" is the only transition.

grant select on public.follows to anon, authenticated;
grant insert, delete on public.follows to authenticated;

-- ---------------------------------------------------------------------------
-- A note on what is NOT here
-- ---------------------------------------------------------------------------
--
-- An index on `reviews` was planned for this migration and then checked
-- against 0005, which already has both halves of it: `reviews_show_created_idx`
-- on `(show_id, created_at desc)` covers the show page's list, and the unique
-- constraint on `(user_id, show_id)` indexes `user_id` as its own prefix,
-- which covers "this person's reviews". Adding either would have been a
-- second copy of an index that exists, paid for on every write.

commit;
