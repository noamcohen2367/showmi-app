import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { Pressable } from './pressable';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Image } from 'expo-image';

import { AnimatedGradientBackground } from './animated-gradient-background';
import { FigureIcon } from './figure-icon';
import { PosterGrid } from './poster-grid';
import { NativeButton } from './native-button';
import { PressableScale } from './pressable-scale';
import { ProfileStats, type Stat } from './profile-stats';
import { ShowPoster } from './show-poster';
import { SpotlightHeader } from './spotlight-header';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { FollowButton } from './follow-button';

import { BackChevron } from '@/constants/icons';
import { BottomTabInset, Colors, Fonts, MaxContentWidth, posterTint, Radius, ScreenTitleSize, Spacing } from '@/constants/theme';
import { fetchPublicProfile, fetchPublicWatchlist, type PublicWatchlist } from '@/data/profile';
import { useAuth } from '@/hooks/use-auth';
import { useFollowCounts } from '@/hooks/use-follow-counts';
import { useHomeFeed } from '@/hooks/use-home-feed';
import { useProfile } from '@/hooks/use-profile';
import { useWatchlist } from '@/hooks/use-watchlist';
import type { Show } from '@/types/show';

/** Posters are portrait; 2:3 is the shape the theatres actually publish. */
const POSTER_ASPECT = 2 / 3;

const AVATAR_SIZE = 88;

/** One section of a profile's wall: catalogue shows plus hand-typed ones. */
type Entries = {
  shows: Show[];
  custom: { id: string; name: string; location?: string }[];
};

/** What a profile is, once everything it needs has arrived. */
type Person = {
  id: string | null;
  fullName: string | null;
  username: string | null;
  bio: string | null;
  imageUrl: string | null;
  seen: Entries;
  /**
   * What they plan to see.
   *
   * Empty unless they publish it — and empty is the only signal there is,
   * by design: nothing the app can read distinguishes "no plans saved" from
   * "plans kept private". See `fetchPublicWatchlist`.
   */
  want: Entries;
};

const countOf = (entries: Entries) => entries.shows.length + entries.custom.length;

type State =
  | { phase: 'loading' }
  | { phase: 'ready'; person: Person }
  /** No such username, or its owner has not opened their profile. */
  | { phase: 'missing' }
  | { phase: 'failed' }
  /** Own profile, nobody signed in. */
  | { phase: 'signedOut' };

/**
 * What the network gave back for somebody else's profile.
 *
 * One union rather than a payload beside a phase flag: the identity and the
 * list of shows arrive together and are meaningless apart, and separate
 * pieces of state can disagree with each other.
 */
type Remote =
  | { phase: 'loading' }
  | {
      phase: 'ready';
      id: string;
      fullName: string | null;
      username: string;
      bio: string | null;
      imageUrl: string | null;
      watchlist: PublicWatchlist;
    }
  | { phase: 'missing' }
  | { phase: 'failed' };

export type ProfileScreenProps =
  /** The signed-in user's own profile, read from the providers. */
  | { isOwnProfile: true }
  /** Somebody else's, read from the public view by username. */
  | { isOwnProfile: false; username: string };

/**
 * One profile screen, for your own and for everybody else's.
 *
 * The two used to be separate files that had already drifted: one showed a
 * two-column grid and the other a settings list, and neither showed what the
 * design asks for. They are the same screen — a person, what they have seen,
 * and a way in — so this is that screen, and `isOwnProfile` decides the few
 * things that genuinely differ: where the data comes from, whether there is
 * a settings button or a back button, and whether an empty grid is an
 * invitation or just a fact about somebody else.
 *
 * One figure still has nothing behind it and says so with an em dash rather
 * than a zero: "shows in common" would need the viewer's own list compared
 * against someone else's, and comparing two watchlists is a feature, not a
 * number. Followers, following and the bio are real since migration 0009.
 */
export function ProfileScreen(props: ProfileScreenProps) {
  const router = useRouter();
  const feed = useHomeFeed();

  // Both sources are read unconditionally — hooks cannot be called behind an
  // `if` — and only one is used. They are a context read and an effect that
  // returns early, so the unused one costs nothing.
  const { user } = useAuth();
  const { profile, ready: profileReady } = useProfile();
  const watchlist = useWatchlist();

  const [remote, setRemote] = useState<Remote>({ phase: 'loading' });

  const username = props.isOwnProfile ? null : props.username;

  useEffect(() => {
    if (username === null) return;
    let cancelled = false;

    (async () => {
      setRemote({ phase: 'loading' });
      try {
        const found = await fetchPublicProfile(username);
        if (cancelled) return;
        if (!found) {
          setRemote({ phase: 'missing' });
          return;
        }
        const watched = await fetchPublicWatchlist(found.id);
        if (cancelled) return;
        // Kept as the raw payload and resolved against the feed below, so a
        // feed that is still loading cannot make this refetch.
        setRemote({
          phase: 'ready',
          id: found.id,
          fullName: found.fullName,
          username: found.username,
          bio: found.bio,
          imageUrl: found.imageUrl,
          watchlist: watched,
        });
      } catch {
        if (!cancelled) setRemote({ phase: 'failed' });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [username]);

  // Whose counts to fetch. Null until known, which the hook reports as
  // `undefined` counts and the stats card renders as an em dash.
  const subjectId = props.isOwnProfile
    ? (user?.id ?? null)
    : remote.phase === 'ready'
      ? remote.id
      : null;

  const { followers, following, refresh: refreshCounts } = useFollowCounts(subjectId);

  // Shows come from the same feed every other screen uses, so there is no
  // second source of show data to keep in sync. An id with no matching show
  // simply does not render — which is what should happen to a show that has
  // left the catalogue.
  const byId = useMemo(() => {
    const all = feed.status === 'ready' ? feed.feed.all : [];
    return new Map(all.map((show) => [show.id, show]));
  }, [feed]);

  /**
   * Turns a list of saved ids into shows — or says why it cannot yet.
   *
   * The catalogue arrives separately from, and later than, the fact that
   * somebody has seen twelve things. Resolving ids against a feed that has
   * not loaded gives an empty list, which the grid below would render as
   * "you have not marked any shows yet" — at a user who has. That is the one
   * sentence this screen must never say wrongly, so having ids and no feed is
   * `loading`, and having ids and a feed that *failed* is `failed`. Only a
   * user with nothing saved is allowed past a broken feed, because for them
   * there is nothing the feed could have added.
   */
  const resolve = (
    ids: readonly string[],
  ): { ok: true; shows: Show[] } | { ok: false; state: State } => {
    if (ids.length === 0) return { ok: true, shows: [] };
    if (feed.status === 'loading') return { ok: false, state: { phase: 'loading' } };
    if (feed.status === 'error') return { ok: false, state: { phase: 'failed' } };
    return {
      ok: true,
      shows: ids.map((id) => byId.get(id)).filter((show): show is Show => !!show),
    };
  };

  const state = computeState();

  function computeState(): State {
    if (props.isOwnProfile) {
      if (!user) return { phase: 'signedOut' };
      if (!profileReady || !watchlist.ready) return { phase: 'loading' };

      const seen = resolve(watchlist.seenIds);
      if (!seen.ok) return seen.state;
      const want = resolve(watchlist.wantIds);
      if (!want.ok) return want.state;

      const asCustom = (items: readonly { id: string; name: string; location?: string }[]) =>
        items.map((item) => ({
          id: item.id,
          name: item.name,
          ...(item.location ? { location: item.location } : {}),
        }));

      return {
        phase: 'ready',
        person: {
          id: user.id,
          fullName: profile?.fullName ?? null,
          username: profile?.username ?? null,
          bio: profile?.bio ?? null,
          imageUrl: profile?.imageUrl ?? null,
          seen: { shows: seen.shows, custom: asCustom(watchlist.customSeen) },
          want: { shows: want.shows, custom: asCustom(watchlist.customWant) },
        },
      };
    }

    if (remote.phase !== 'ready') return remote;

    const seen = resolve(remote.watchlist.seen.showIds);
    if (!seen.ok) return seen.state;
    const want = resolve(remote.watchlist.want.showIds);
    if (!want.ok) return want.state;

    return {
      phase: 'ready',
      person: {
        id: remote.id,
        fullName: remote.fullName,
        username: remote.username,
        bio: remote.bio,
        imageUrl: remote.imageUrl,
        seen: { shows: seen.shows, custom: remote.watchlist.seen.custom },
        want: { shows: want.shows, custom: remote.watchlist.want.custom },
      },
    };
  }

  // Signed out, your own profile has nothing to show but a way in — so it
  // gets its own plain screen rather than an empty spotlight header.
  if (state.phase === 'signedOut') {
    return <SignedOutProfile />;
  }

  return (
    <ThemedView style={styles.container}>
      {/* Mounted per screen, and that is not the duplication it looks like.

          `react-native-screens`' native tabs host paints its own container
          with `UIColor.systemBackgroundColor` — opaque black under a dark
          appearance — and `expo-router`'s `NativeTabs` exposes no
          `nativeContainerStyle` to override it, unlike its native *stack*,
          which does. So the one mounted in the root layout is behind that
          host on every tab and never visible here.

          It is `absoluteFill` with `pointerEvents="none"`, so being first
          costs no layout and takes no touches. */}
      <AnimatedGradientBackground />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>
        <SpotlightHeader>
          <SafeAreaView edges={['top']}>
            <View style={props.isOwnProfile ? styles.titleBar : styles.bar}>
              {props.isOwnProfile ? (
                <>
                  <ThemedText type="title" style={styles.screenTitle} numberOfLines={1}>
                    פרופיל
                  </ThemedText>
                  <NativeButton
                    systemImage="gearshape"
                    accessibilityLabel="הגדרות"
                    width={40}
                    height={40}
                    onPress={() => router.push('/settings')}
                  />
                </>
              ) : (
                <Pressable
                  onPress={() => router.back()}
                  accessibilityRole="button"
                  accessibilityLabel="חזרה"
                  hitSlop={Spacing.three}>
                  <Ionicons name={BackChevron} size={26} color={Colors.text} />
                </Pressable>
              )}
            </View>

            <View style={styles.identity}>
              <View style={styles.avatar}>
                {state.phase === 'ready' && state.person.imageUrl ? (
                  <Image
                    source={{ uri: state.person.imageUrl }}
                    style={styles.avatarImage}
                    contentFit="cover"
                    transition={150}
                  />
                ) : (
                  // The logo's figure, not initials: an initial looks like a
                  // real avatar that failed to load, the figure looks like a
                  // person this app has no photograph of.
                  <FigureIcon size={AVATAR_SIZE * 0.62} color={Colors.text} />
                )}
              </View>

              {state.phase === 'ready' ? (
                <>
                  <ThemedText type="subtitle" style={styles.name}>
                    {state.person.fullName ?? (state.person.username ? `@${state.person.username}` : 'פרופיל')}
                  </ThemedText>
                  {state.person.fullName && state.person.username ? (
                    <ThemedText themeColor="textSecondary" style={styles.handle}>
                      @{state.person.username}
                    </ThemedText>
                  ) : null}
                  {state.person.bio ? (
                    <ThemedText type="small" themeColor="textSecondary" style={styles.bio}>
                      {state.person.bio}
                    </ThemedText>
                  ) : null}

                  {/* Renders nothing for your own profile, for a signed-out
                      viewer, or while it does not know whether you already
                      follow — see `FollowButton`. */}
                  {!props.isOwnProfile && state.person.id ? (
                    <View style={styles.followWrap}>
                      <FollowButton userId={state.person.id} onChange={refreshCounts} />
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>

            {state.phase === 'ready' ? (
              <View style={styles.statsWrap}>
                <ProfileStats
                  stats={statsFor(props.isOwnProfile, state.person, followers, following, (direction) =>
                    router.push({
                      pathname: '/follows',
                      params: {
                        userId: state.person.id as string,
                        direction,
                        ...(state.person.fullName ? { name: state.person.fullName } : {}),
                      },
                    }),
                  )}
                />
              </View>
            ) : null}
          </SafeAreaView>
        </SpotlightHeader>

        <View style={styles.body}>
          {state.phase === 'loading' ? (
            <ActivityIndicator color={Colors.primary} style={styles.spinner} />
          ) : state.phase === 'missing' ? (
            <Message title="הפרופיל לא נמצא" text="ייתכן ששם המשתמש שגוי, או שהפרופיל הזה סגור." />
          ) : state.phase === 'failed' ? (
            <Message title="לא הצלחנו לטעון" text="בדקו את החיבור ונסו שוב." />
          ) : countOf(state.person.seen) === 0 && countOf(state.person.want) === 0 ? (
            <Message
              title={props.isOwnProfile ? 'עוד לא סימנת הצגות' : 'עוד לא סומנו הצגות'}
              text={
                props.isOwnProfile
                  ? 'כל הצגה שתסמנו שראיתם תופיע כאן.'
                  : 'כשהם יסמנו הצגות שראו, הן יופיעו כאן.'
              }
              {...(props.isOwnProfile
                ? { action: { label: 'הוספת הצגה שראיתי', onPress: () => router.push('/add-seen') } }
                : {})}
            />
          ) : (
            <>
              <Wall title="ראיתי" entries={state.person.seen} />
              {/* On somebody else's profile this section is present only if
                  they publish their plans; there is no way to tell from here
                  whether an absent section means "private" or "empty", which
                  is the point. On your own it is simply your want list. */}
              <Wall title="רוצה לראות" entries={state.person.want} />
            </>
          )}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

/**
 * One titled wall of posters.
 *
 * Renders nothing when it has nothing, rather than a heading over an empty
 * space — which matters most for "want to see" on somebody else's profile,
 * where an empty section would announce that they have a private list.
 */
function Wall({ title, entries }: { title: string; entries: Entries }) {
  const router = useRouter();

  if (countOf(entries) === 0) return null;

  return (
    <View style={styles.wall}>
      <ThemedText type="smallBold">{title}</ThemedText>

      <PosterGrid columns={3}>
        {entries.shows.map((show) => (
          <PosterCell
            key={show.id}
            name={show.name}
            onPress={() => router.push(`/show/${show.id}`)}>
            <ShowPoster show={show} style={styles.poster} showFallbackLabel={false} />
          </PosterCell>
        ))}

        {/* A hand-typed show has no artwork and no page to open — it is a
            record, not a catalogue entry. It still gets a poster of its own
            colour so the grid stays a grid. */}
        {entries.custom.map((item) => (
          <PosterCell key={item.id} name={item.name}>
            <CustomPoster id={item.id} />
          </PosterCell>
        ))}
      </PosterGrid>
    </View>
  );
}

/**
 * The figures under the name.
 *
 * `undefined` anywhere here prints as an em dash rather than a zero — a
 * count that has not loaded is not a count of none, and "0 followers" is a
 * claim this screen has no business making on someone's behalf.
 *
 * Counts what they have *seen*, not what is on the wall: the plans section
 * comes and goes with a privacy switch, and a headline number that changed
 * when somebody opened their plans would be measuring the wrong thing.
 */
function statsFor(
  isOwnProfile: boolean,
  person: Person,
  followers: number | undefined,
  following: number | undefined,
  open: (direction: 'followers' | 'following') => void,
): Stat[] {
  // Only where there is somebody to look up. `ProfileStats` separately
  // refuses to make a cell pressable when its number is unknown, so a
  // dash never pretends to lead anywhere.
  const canOpen = !!person.id;

  return [
    { label: 'הצגות', value: countOf(person.seen) },
    {
      label: 'עוקבים',
      value: followers,
      ...(canOpen ? { onPress: () => open('followers') } : {}),
    },
    isOwnProfile
      ? {
          label: 'נעקבים',
          value: following,
          ...(canOpen ? { onPress: () => open('following') } : {}),
        }
      : // Still nothing behind it: "in common" would mean comparing the
        // viewer's own list against this one, which is a feature rather than
        // a number, and no query here does it.
        { label: 'במשותף' },
  ];
}

function PosterCell({
  name,
  onPress,
  children,
}: {
  name: string;
  onPress?: () => void;
  children: React.ReactNode;
}) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={name}
      style={styles.cell}>
      <View style={styles.posterFrame}>{children}</View>
      {/* The name below the poster rather than inside it. At three columns a
          card is about 110pt wide; a title laid over the artwork at that size
          is either unreadable or covers the poster it is labelling. */}
      <ThemedText type="small" numberOfLines={2} style={styles.cellName}>
        {name}
      </ThemedText>
    </PressableScale>
  );
}

function CustomPoster({ id }: { id: string }) {
  const [from] = posterTint(id);
  return (
    <View style={[styles.poster, styles.customPoster, { backgroundColor: from }]}>
      <FigureIcon size={32} color={Colors.onImage} />
    </View>
  );
}

/**
 * Your own profile, with nobody signed in.
 *
 * Flat, from the same matte set as sign-in: a solid ground with no spotlight
 * beams, and the way in centred where a thumb reaches it.
 */
function SignedOutProfile() {
  const router = useRouter();

  return (
    <View style={styles.flatContainer}>
      <SafeAreaView edges={['top']} style={styles.flatSafeArea}>
        <View style={styles.titleBar}>
          <ThemedText type="title" style={styles.screenTitle} numberOfLines={1}>
            פרופיל
          </ThemedText>
          <Pressable
            onPress={() => router.push('/settings')}
            accessibilityRole="button"
            accessibilityLabel="הגדרות"
            hitSlop={Spacing.two}
            style={({ pressed }) => [styles.flatIconButton, pressed && styles.pressed]}>
            <Ionicons name="settings-outline" size={20} color={Colors.text} />
          </Pressable>
        </View>

        <View style={styles.flatCenter}>
          <View style={styles.flatAvatar}>
            <Ionicons name="person-outline" size={38} color={Colors.text} />
          </View>
          <ThemedText style={styles.flatTitle}>אין עדיין חשבון</ThemedText>
          <ThemedText style={styles.flatBody}>
            התחברו כדי לשמור הצגות שראיתם ולראות מה אחרים ראו.
          </ThemedText>
          <Pressable
            onPress={() => router.push('/sign-in')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.flatCta, pressed && styles.flatCtaPressed]}>
            <ThemedText style={styles.flatCtaLabel}>התחברות</ThemedText>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Message({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.message}>
      <ThemedText type="smallBold" style={styles.centeredText}>
        {title}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
        {text}
      </ThemedText>
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <ThemedText type="smallBold" themeColor="onPrimary">
            {action.label}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // Transparent so the app-wide gradient behind every screen shows through.
    backgroundColor: 'transparent',
  },
  scroll: {
    paddingBottom: BottomTabInset + Spacing.five,
  },
  bar: {
    // Leading edge under RTL, which is where a back or settings control
    // belongs.
    alignItems: 'flex-start',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  // The profile *tab*'s bar: the screen title where search and the
  // watchlist put theirs, with the settings button at the far end of the
  // same row. Another person's profile is a pushed page, not a tab, and
  // keeps `bar` with its back button instead.
  titleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.five,
  },
  screenTitle: {
    fontSize: ScreenTitleSize,
    lineHeight: 40,
  },
  identity: {
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    // Clips the photograph to the circle.
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.glass,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    marginBottom: Spacing.two,
  },
  name: {
    textAlign: 'center',
  },
  handle: {
    // Latin text, so it reads left-to-right even on a right-to-left screen.
    textAlign: 'center',
    writingDirection: 'ltr',
  },
  bio: {
    textAlign: 'center',
    paddingTop: Spacing.two,
    // Narrower than the screen: a centred line of 160 characters running the
    // full width is hard to track back to the start of the next line.
    maxWidth: 320,
  },
  followWrap: {
    paddingTop: Spacing.three,
  },
  statsWrap: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    // The spotlights fade out over this, so the header has to extend past the
    // stats card rather than ending at it.
    paddingBottom: Spacing.five,
  },
  body: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  spinner: {
    marginTop: Spacing.five,
  },
  wall: {
    gap: Spacing.two,
    paddingBottom: Spacing.four,
  },
  cell: {
    gap: Spacing.one,
  },
  posterFrame: {
    width: '100%',
    aspectRatio: POSTER_ASPECT,
    borderRadius: Radius.control,
    overflow: 'hidden',
    backgroundColor: Colors.backgroundElement,
  },
  poster: {
    width: '100%',
    height: '100%',
  },
  customPoster: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellName: {
    textAlign: 'center',
  },
  message: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.five,
  },
  centeredText: {
    textAlign: 'center',
  },
  button: {
    marginTop: Spacing.two,
    backgroundColor: Colors.primaryButton,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderRadius: Radius.pill,
  },
  pressed: {
    opacity: 0.7,
  },
  flatContainer: {
    flex: 1,
    backgroundColor: Colors.flatBackground,
  },
  flatSafeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  flatIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.flatSurface,
    borderWidth: 1,
    borderColor: Colors.flatHairline,
  },
  flatCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    // Clears the tab bar, so "centre" means the centre of what is visible.
    paddingBottom: BottomTabInset + Spacing.four,
  },
  flatAvatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.flatSurface,
    borderWidth: 1,
    borderColor: Colors.flatHairline,
    marginBottom: Spacing.one,
  },
  flatTitle: {
    fontSize: 26,
    lineHeight: 32,
    fontFamily: Fonts.bodyBold,
    color: Colors.text,
    textAlign: 'center',
  },
  flatBody: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: Fonts.body,
    color: Colors.flatTextSecondary,
    textAlign: 'center',
    maxWidth: 300,
  },
  flatCta: {
    width: '100%',
    maxWidth: 320,
    height: 52,
    marginTop: Spacing.two,
    borderRadius: Radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.cta,
  },
  flatCtaPressed: {
    opacity: 0.85,
  },
  flatCtaLabel: {
    fontSize: 16,
    lineHeight: 20,
    fontFamily: Fonts.bodyBold,
    color: Colors.onCta,
  },
});
