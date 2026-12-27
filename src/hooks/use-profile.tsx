import { usePathname, useRouter } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { fetchOwnProfile, type Profile } from '@/data/profile';
import { useAuth } from '@/hooks/use-auth';

type ProfileContextValue = {
  /** Null while signed out, or while the row has not been read yet. */
  profile: Profile | null;
  /** False until the first read settles, either way. */
  ready: boolean;
  /** Re-reads the row — call after saving changes to it. */
  refresh: () => Promise<void>;
};

const ProfileContext = createContext<ProfileContextValue | null>(null);

/** The screen that collects what a new account is missing. */
const ONBOARDING_ROUTE = '/complete-profile';

type Loaded = {
  /** Whose read this was — null for the signed-out state. */
  userId: string | null;
  profile: Profile | null;
  failed: boolean;
};

async function readProfile(userId: string | null): Promise<Loaded> {
  if (!userId) return { userId, profile: null, failed: false };
  try {
    return { userId, profile: await fetchOwnProfile(), failed: false };
  } catch {
    return { userId, profile: null, failed: true };
  }
}

/**
 * Holds the signed-in user's own profile row, and sends them to fill it in
 * when it is not usable yet.
 *
 * Signing in with an emailed link produces an account that knows an address
 * and nothing else — there is no sign-up form on which to have asked for a
 * name. So the gate lives here: a session with no username is sent to the
 * onboarding screen, from wherever they were.
 *
 * It is keyed on the username rather than on "have we seen this user
 * before", because it also has to catch accounts created before any of this
 * existed. Those have a profile row and no name in it.
 */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const { user, ready: authReady } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  // `user.id`, not `user`: a fresh user object arrives on every token
  // refresh, and depending on it would refetch the profile roughly hourly.
  const userId = user?.id ?? null;

  // The result of the last read, stamped with whose it was. `ready` is
  // derived from the stamp rather than kept as its own flag, because a flag
  // goes stale for one render whenever the user changes: on signing in, the
  // signed-out read's `ready = true` was still standing while `userId` was
  // already set and `profile` still null — which the gate below read as "a
  // signed-in account with no username" and sent every returning user to
  // onboarding.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const ready = authReady && loaded !== null && loaded.userId === userId;
  const profile = ready ? loaded.profile : null;
  const failed = ready && loaded.failed;

  // For `refresh`, which runs outside the effect and so has no `cancelled`
  // flag: a result that comes back after the user changed is dropped.
  const currentUserId = useRef(userId);
  useEffect(() => {
    currentUserId.current = userId;
  }, [userId]);

  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    void readProfile(userId).then((result) => {
      if (!cancelled) setLoaded(result);
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, userId]);

  const refresh = useCallback(async () => {
    const result = await readProfile(userId);
    if (currentUserId.current === result.userId) setLoaded(result);
  }, [userId]);

  useEffect(() => {
    // Every condition here is a reason not to redirect, and the last one is
    // what stops the screen from sending itself back to itself.
    if (!ready || !userId) return;
    // A failed read is not evidence that the username is missing, and must
    // not strand anyone on the onboarding screen.
    if (failed) return;
    if (profile?.username) return;
    if (pathname === ONBOARDING_ROUTE) return;

    router.replace(ONBOARDING_ROUTE);
  }, [ready, userId, failed, profile?.username, pathname, router]);

  const value = useMemo<ProfileContextValue>(
    () => ({ profile, ready, refresh }),
    [profile, ready, refresh],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfile must be used inside <ProfileProvider> (mounted in the root layout).');
  }
  return context;
}
