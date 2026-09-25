import { ProfileScreen } from '@/components/profile-screen';

/**
 * Tab 4 — the signed-in user's own profile.
 *
 * Everything it used to hold is now elsewhere: the person and what they have
 * seen are in `ProfileScreen`, shared with `u/[username]`, and the settings
 * rows that used to be this whole screen moved to `app/settings.tsx`, behind
 * the gear in the header.
 */
export default function OwnProfileTab() {
  return <ProfileScreen isOwnProfile />;
}
