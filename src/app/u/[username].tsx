import { useLocalSearchParams } from 'expo-router';

import { ProfileScreen } from '@/components/profile-screen';

/**
 * Somebody else's profile.
 *
 * The same screen as your own — see `ProfileScreen`, which also explains why
 * a closed profile and a username nobody ever took give the same answer.
 *
 * Only shows marked seen ever appear here. "Want to see" is a plan — it says
 * where somebody intends to be on a given evening — and opening a profile
 * publishes where you have been, not where you are going.
 */
export default function PublicProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();

  return <ProfileScreen isOwnProfile={false} username={username} />;
}
