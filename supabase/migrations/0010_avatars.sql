-- showmi: somewhere to put a profile picture.
--
-- Run AFTER 0009. `profiles.profile_image_url` has existed since the table
-- did and has been writable by its owner since 0003 — what was missing was
-- anywhere to put the file it points at.
--
-- The whole file is one transaction, for the reason 0009 gives: several
-- statements here depend on the one before, and a half-applied storage
-- policy is a worse state than none.

begin;

-- ---------------------------------------------------------------------------
-- 1. The bucket
-- ---------------------------------------------------------------------------

/**
 * Public, deliberately.
 *
 * An avatar appears next to its owner's name in search results, in follower
 * lists and on their public profile — all places a stranger is already
 * allowed to be. Making the bucket private would mean minting a signed URL
 * per picture per render, which is a network round trip inside every list
 * row, and a link that expires mid-scroll.
 *
 * What "public" does *not* mean: anyone can write. Reads are open; every
 * write is confined to the uploader's own folder by the policies below.
 *
 * `file_size_limit` is bytes. A megabyte is generous for something rendered
 * at 88 points — the app downscales before uploading, and this is the
 * backstop for a client that does not.
 */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  1048576,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- 2. Who may write, and where
-- ---------------------------------------------------------------------------

/**
 * Every object lives under a folder named for its owner's user id:
 *
 *     avatars/<auth.uid()>/<something>.jpg
 *
 * `storage.foldername(name)` splits the path, and `[1]` is that first
 * segment — Postgres arrays are 1-indexed. Comparing it to `auth.uid()` is
 * what stops one account writing into another's folder, which is the only
 * thing standing between a public bucket and anyone replacing anyone's
 * face.
 *
 * Separate policies per operation rather than one `for all`: a single
 * policy serves as both `using` and `with check`, and insert and delete are
 * not the same question. Update needs both — `using` decides which rows it
 * may touch, `with check` what it may leave behind — or a user could move a
 * file out of their own folder and into somebody else's.
 */
create policy "avatars are readable by anyone" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'avatars');

create policy "upload your own avatar" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "replace your own avatar" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "delete your own avatar" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- 3. The public view gains the picture
-- ---------------------------------------------------------------------------

-- Recreated rather than replaced: `create or replace view` cannot add a
-- column. Dropping also drops the grant, so it is restated — and
-- `security_invoker = false` is kept for the reason 0006 sets out at length.
drop view public.public_profiles;

create view public.public_profiles
with (security_invoker = false) as
select id, username, full_name, bio, profile_image_url
from public.profiles
where is_public and username is not null;

grant select on public.public_profiles to anon, authenticated;

commit;
