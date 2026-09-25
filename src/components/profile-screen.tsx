import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FigureIcon } from './figure-icon';
import { PosterGrid } from './poster-grid';
import { ProfileStats, type Stat } from './profile-stats';
import { ShowPoster } from './show-poster';
import { SpotlightHeader } from './spotlight-header';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

import { BottomTabInset, Colors, MaxContentWidth, posterTint, Radius, Spacing } from '@/constants/theme';
import { fetchPublicProfile, fetchPublicSeen, type PublicSeen } from '@/data/profile';
import { useAuth } from '@/hooks/use-auth';
import { useHomeFeed } from '@/hooks/use-home-feed';
import { useProfile } from '@/hooks/use-profile';
import { useWatchlist } from '@/hooks/use-watchlist';
import type { Show } from '@/types/show';

/** Posters are portrait; 2:3 is the shape the theatres actually publish. */
const POSTER_ASPECT = 2 / 3;

const AVATAR_SIZE = 88;

/** What a profile is, once everything it needs has arrived. */
type Person = {
  fullName: string | null;
  username: string | null;
  /** Catalogue shows they have seen. */
  shows: Show[];
  /** Hand-typed shows they have seen. */
  custom: { id: string; name: string; location?: string }[];
};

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
  | { phase: 'ready'; fullName: string | null; username: string; seen: PublicSeen }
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
 * What it deliberately does not have: followers, following, shows in common,
 * and a bio. There is no `follows` table and no `bio` column, and inventing
 * a schema to fill a card would be the expensive kind of wrong. Those cells
 * render an em dash until the migration that gives them meaning has run.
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
        const seen = await fetchPublicSeen(found.id);
        if (cancelled) return;
        // Kept as the raw payload and resolved against the feed below, so a
        // feed that is still loading cannot make this refetch.
        setRemote({ phase: 'ready', fullName: found.fullName, username: found.username, seen });
      } catch {
        if (!cancelled) setRemote({ phase: 'failed' });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [username]);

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

      const resolved = resolve(watchlist.seenIds);
      if (!resolved.ok) return resolved.state;

      return {
        phase: 'ready',
        person: {
          fullName: profile?.fullName ?? null,
          username: profile?.username ?? null,
          shows: resolved.shows,
          custom: watchlist.customSeen.map((item) => ({
            id: item.id,
            name: item.name,
            ...(item.location ? { location: item.location } : {}),
          })),
        },
      };
    }

    if (remote.phase !== 'ready') return remote;

    const resolved = resolve(remote.seen.showIds);
    if (!resolved.ok) return resolved.state;

    return {
      phase: 'ready',
      person: {
        fullName: remote.fullName,
        username: remote.username,
        shows: resolved.shows,
        custom: remote.seen.custom,
      },
    };
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>
        <SpotlightHeader>
          <SafeAreaView edges={['top']}>
            <View style={styles.bar}>
              {props.isOwnProfile ? (
                <Pressable
                  onPress={() => router.push('/settings')}
                  accessibilityRole="button"
                  accessibilityLabel="הגדרות"
                  hitSlop={Spacing.three}>
                  <Ionicons name="settings-outline" size={24} color={Colors.text} />
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => router.back()}
                  accessibilityRole="button"
                  accessibilityLabel="חזרה"
                  hitSlop={Spacing.three}>
                  {/* RTL: "back" points the way the text flows, which is right. */}
                  <Ionicons name="chevron-forward" size={26} color={Colors.text} />
                </Pressable>
              )}
            </View>

            <View style={styles.identity}>
              <View style={styles.avatar}>
                <FigureIcon size={AVATAR_SIZE * 0.62} color={Colors.text} />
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
                </>
              ) : null}
            </View>

            {state.phase === 'ready' ? (
              <View style={styles.statsWrap}>
                <ProfileStats stats={statsFor(props.isOwnProfile, state.person)} />
              </View>
            ) : null}
          </SafeAreaView>
        </SpotlightHeader>

        <View style={styles.body}>
          {state.phase === 'loading' ? (
            <ActivityIndicator color={Colors.primary} style={styles.spinner} />
          ) : state.phase === 'signedOut' ? (
            <Message
              title="אין עדיין חשבון"
              text="התחברו כדי לשמור הצגות שראיתם ולראות מה אחרים ראו."
              action={{ label: 'התחברות', onPress: () => router.push('/sign-in') }}
            />
          ) : state.phase === 'missing' ? (
            <Message title="הפרופיל לא נמצא" text="ייתכן ששם המשתמש שגוי, או שהפרופיל הזה סגור." />
          ) : state.phase === 'failed' ? (
            <Message title="לא הצלחנו לטעון" text="בדקו את החיבור ונסו שוב." />
          ) : state.person.shows.length + state.person.custom.length === 0 ? (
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
            <PosterGrid columns={3}>
              {state.person.shows.map((show) => (
                <PosterCell
                  key={show.id}
                  name={show.name}
                  onPress={() => router.push(`/show/${show.id}`)}>
                  <ShowPoster show={show} style={styles.poster} showFallbackLabel={false} />
                </PosterCell>
              ))}

              {/* A hand-typed show has no artwork and no page to open — it is
                  a record, not a catalogue entry. It still gets a poster of
                  its own colour so the grid stays a grid. */}
              {state.person.custom.map((item) => (
                <PosterCell key={item.id} name={item.name}>
                  <CustomPoster id={item.id} />
                </PosterCell>
              ))}
            </PosterGrid>
          )}
        </View>
      </ScrollView>
    </ThemedView>
  );
}

/**
 * The figures under the name.
 *
 * Three of the four have nothing behind them yet, and say so with a dash
 * rather than a zero — "0 followers" is a claim, and it would be a false one.
 */
function statsFor(isOwnProfile: boolean, person: Person): Stat[] {
  const seen = person.shows.length + person.custom.length;

  return [
    { label: 'הצגות', value: seen },
    { label: 'עוקבים' },
    isOwnProfile ? { label: 'נעקבים' } : { label: 'במשותף' },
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
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'image'}
      accessibilityLabel={name}
      style={({ pressed }) => [styles.cell, pressed && onPress && styles.pressed]}>
      <View style={styles.posterFrame}>{children}</View>
      {/* The name below the poster rather than inside it. At three columns a
          card is about 110pt wide; a title laid over the artwork at that size
          is either unreadable or covers the poster it is labelling. */}
      <ThemedText type="small" numberOfLines={2} style={styles.cellName}>
        {name}
      </ThemedText>
    </Pressable>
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
  identity: {
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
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
});
