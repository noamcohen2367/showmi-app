/**
 * Uploading a profile picture.
 *
 * The file goes to the `avatars` bucket under a folder named for the user's
 * id, which is what the storage policies in migration 0010 check. The
 * resulting public URL is written to `profiles.profile_image_url`, so every
 * screen that already reads a profile gets the picture for free.
 */

import { decode } from 'base64-arraybuffer';

import { supabase } from './supabase';

const BUCKET = 'avatars';

/**
 * Stores one picture and returns its public URL.
 *
 * `base64` rather than a `fetch`-ed blob. React Native's `fetch` on a
 * `file://` URI returns a Blob whose `arrayBuffer()` is not implemented by
 * the polyfill, so the upload silently sends zero bytes — a well-known
 * trap, and one that fails as a valid-looking empty object rather than as
 * an error. `expo-image-picker` hands back base64 directly when asked, and
 * `decode` turns it into the ArrayBuffer the storage client wants.
 *
 * The object name carries a timestamp, so replacing a picture writes a new
 * file rather than overwriting one. That matters because the old URL is
 * already cached in every list that rendered it: overwriting in place would
 * leave those showing the previous face until something evicted them.
 */
export async function uploadAvatar({
  userId,
  base64,
  extension,
  mimeType,
}: {
  userId: string;
  base64: string;
  /** From the picked asset, e.g. `jpg`. */
  extension: string;
  mimeType: string;
}): Promise<string> {
  // The folder is the user's id. The storage policy compares exactly this
  // segment against `auth.uid()`, so nothing else may be put here.
  const path = `${userId}/${Date.now()}.${extension}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, decode(base64), { contentType: mimeType, upsert: false });

  if (error) throw error;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

/**
 * Removes every picture this user has uploaded except the current one.
 *
 * Called after a successful change. Without it each replacement leaves the
 * old file behind for ever — the bucket is the one place in this app where
 * nothing is ever otherwise deleted, and a user who changes their picture
 * weekly would accumulate a folder nobody ever looks at.
 *
 * Failure is swallowed on purpose: the new picture is already saved and
 * shown, and tidying is not worth an error in front of somebody who just
 * succeeded at something.
 */
export async function pruneOldAvatars(userId: string, keepUrl: string): Promise<void> {
  try {
    const { data, error } = await supabase.storage.from(BUCKET).list(userId);
    if (error || !data) return;

    const stale = data
      .map((file) => `${userId}/${file.name}`)
      .filter((path) => !keepUrl.endsWith(path));

    if (stale.length > 0) await supabase.storage.from(BUCKET).remove(stale);
  } catch {
    // Deliberately silent. See above.
  }
}
