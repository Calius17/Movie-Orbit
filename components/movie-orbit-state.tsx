'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from '@supabase/supabase-js';

import type { MovieResult } from '@/components/tmdb-search';
import { toSessionProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import type {
  PlanTier,
  Profile,
  Role,
  SessionProfile,
} from '@/lib/types';
import {
  type WatchStatus,
  type WatchlistItem,
  type WatchlistItemDto,
  toWatchlistItem,
} from '@/lib/watchlist';

export type { PlanTier, Role, WatchStatus, WatchlistItem };

export type UserNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: number;
  actionHref: string;
  actionLabel: string;
};

export type HomeRecommendation = {
  id: string;
  title: string;
  note: string;
  createdAt: number;
  createdByEmail: string;
  createdByName: string;
};

export type WatchPartyStatus = 'scheduled' | 'live' | 'ended';

export type WatchParty = {
  id: string;
  code: string;
  movieId: number | null;
  movieTitle: string;
  posterPath: string | null;
  scheduledAt: string;
  notes: string;
  status: WatchPartyStatus;
  hostEmail: string;
  hostName: string;
  guests: { email: string; name: string; joinedAt: number }[];
  createdAt: number;
};

type DashboardState = {
  isAuthenticated: boolean;
  userId: string;
  accountName: string;
  email: string;
  role: Role;
  plan: PlanTier;
  watchlist: WatchlistItem[];
};

export type ManagedAccount = {
  id: string;
  name: string;
  email: string;
  role: Role;
  plan: PlanTier;
  createdAt: number;
};

type CreateWatchPartyInput = {
  movieId: number | null;
  movieTitle: string;
  posterPath?: string | null;
  scheduledAt: string;
  notes: string;
};

const ACCOUNT_DATA_KEY = 'movie-orbit-account-data';
const NOTIFICATION_PREFS_KEY = 'movie-orbit-notification-prefs';
const WATCH_PARTIES_KEY = 'movie-orbit-watch-parties';
const HOME_RECOMMENDATIONS_KEY = 'movie-orbit-home-recommendations';

type NotificationPrefs = {
  dismissedIds: string[];
  lastSeenAt: number;
};

const defaultState: DashboardState = {
  isAuthenticated: false,
  userId: '',
  accountName: '',
  email: '',
  role: 'user',
  plan: 'free',
  watchlist: [],
};

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function loadWatchParties(): WatchParty[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const rawValue = window.localStorage.getItem(WATCH_PARTIES_KEY);
    if (!rawValue) {
      return [];
    }

    const parsed = JSON.parse(rawValue) as Partial<WatchParty>[];

    return parsed
      .filter((party) => typeof party.movieTitle === 'string')
      .map((party) => ({
        id: party.id ?? crypto.randomUUID(),
        code:
          typeof party.code === 'string' && party.code
            ? party.code
            : generatePartyCode(),
        movieId: typeof party.movieId === 'number' ? party.movieId : null,
        movieTitle: party.movieTitle ?? 'Untitled watch party',
        posterPath:
          typeof party.posterPath === 'string' ? party.posterPath : null,
        scheduledAt:
          typeof party.scheduledAt === 'string' ? party.scheduledAt : '',
        notes: typeof party.notes === 'string' ? party.notes : '',
        status:
          party.status === 'live' || party.status === 'ended'
            ? party.status
            : 'scheduled',
        hostEmail: normalizeEmail(party.hostEmail ?? ''),
        hostName: party.hostName ?? 'Host',
        guests: Array.isArray(party.guests)
          ? party.guests
              .filter(
                (
                  guest,
                ): guest is { email: string; name: string; joinedAt: number } =>
                  Boolean(
                    guest &&
                    typeof guest.email === 'string' &&
                    typeof guest.name === 'string',
                  ),
              )
              .map((guest) => ({
                email: normalizeEmail(guest.email),
                name: guest.name,
                joinedAt:
                  typeof guest.joinedAt === 'number'
                    ? guest.joinedAt
                    : Date.now(),
              }))
          : [],
        createdAt:
          typeof party.createdAt === 'number' ? party.createdAt : Date.now(),
      }));
  } catch {
    return [];
  }
}

function saveWatchParties(parties: WatchParty[]) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(WATCH_PARTIES_KEY, JSON.stringify(parties));
}

function generatePartyCode() {
  return crypto.randomUUID().slice(0, 8).toUpperCase();
}

function loadHomeRecommendations(): HomeRecommendation[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const rawValue = window.localStorage.getItem(HOME_RECOMMENDATIONS_KEY);
    if (!rawValue) {
      return [];
    }

    const parsed = JSON.parse(rawValue) as Partial<HomeRecommendation>[];

    return parsed
      .filter((item) => typeof item.title === 'string' && item.title.trim())
      .map((item) => ({
        id: item.id ?? crypto.randomUUID(),
        title: item.title!.trim(),
        note: typeof item.note === 'string' ? item.note : '',
        createdAt:
          typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
        createdByEmail: normalizeEmail(item.createdByEmail ?? ''),
        createdByName:
          typeof item.createdByName === 'string' && item.createdByName
            ? item.createdByName
            : 'Staff',
      }))
      .sort((left, right) => right.createdAt - left.createdAt);
  } catch {
    return [];
  }
}

function saveHomeRecommendations(recommendations: HomeRecommendation[]) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(
    HOME_RECOMMENDATIONS_KEY,
    JSON.stringify(recommendations),
  );
}

function loadNotificationPrefsMap(): Record<string, NotificationPrefs> {
  if (typeof window === 'undefined') {
    return {};
  }

  try {
    const rawValue = window.localStorage.getItem(NOTIFICATION_PREFS_KEY);
    if (!rawValue) {
      return {};
    }

    const parsed = JSON.parse(rawValue) as Record<
      string,
      Partial<NotificationPrefs>
    >;

    return Object.fromEntries(
      Object.entries(parsed).map(([email, prefs]) => [
        normalizeEmail(email),
        {
          dismissedIds: Array.isArray(prefs.dismissedIds)
            ? prefs.dismissedIds
            : [],
          lastSeenAt:
            typeof prefs.lastSeenAt === 'number' ? prefs.lastSeenAt : 0,
        },
      ]),
    );
  } catch {
    return {};
  }
}

function saveNotificationPrefsMap(map: Record<string, NotificationPrefs>) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(map));
}

function getNotificationPrefs(email: string): NotificationPrefs {
  const map = loadNotificationPrefsMap();
  const normalizedEmail = normalizeEmail(email);

  return map[normalizedEmail] ?? { dismissedIds: [], lastSeenAt: 0 };
}

function persistNotificationPrefs(email: string, prefs: NotificationPrefs) {
  const map = loadNotificationPrefsMap();
  const normalizedEmail = normalizeEmail(email);

  map[normalizedEmail] = prefs;
  saveNotificationPrefsMap(map);
}

function buildWatchlistNotifications(watchlist: WatchlistItem[]) {
  const now = Date.now();
  const addedAt = (item: WatchlistItem) => new Date(item.addedAt).getTime();
  const planToWatch = watchlist.filter((item) => item.status === 'plan');
  const watching = watchlist.filter((item) => item.status === 'watching');
  const watchedWithoutFeedback = watchlist.filter(
    (item) =>
      item.status === 'watched' && item.myRating === null && !item.notes.trim(),
  );

  const notifications: UserNotification[] = [];

  if (planToWatch.length > 0) {
    notifications.push({
      id: `plan-count-${planToWatch.length}`,
      title: 'Plan-to-watch reminder',
      message: `You have ${planToWatch.length} movie${planToWatch.length === 1 ? '' : 's'} queued in Plan to watch.`,
      createdAt: Math.max(...planToWatch.map(addedAt)),
      actionHref: '/watchlist',
      actionLabel: 'Open watchlist',
    });
  }

  planToWatch
    .filter((item) => now - addedAt(item) >= 7 * 24 * 60 * 60 * 1000)
    .sort((left, right) => addedAt(left) - addedAt(right))
    .slice(0, 3)
    .forEach((item) => {
      const daysQueued = Math.floor(
        (now - addedAt(item)) / (24 * 60 * 60 * 1000),
      );

      notifications.push({
        id: `plan-aged-${item.id}`,
        title: 'Movie waiting in your queue',
        message: `${item.title} has been in Plan to watch for ${daysQueued} days.`,
        createdAt: addedAt(item),
        actionHref: '/watchlist',
        actionLabel: 'Update status',
      });
    });

  if (watching.length > 0) {
    notifications.push({
      id: `watching-count-${watching.length}`,
      title: 'Continue watching',
      message: `You are currently watching ${watching.length} movie${watching.length === 1 ? '' : 's'}.`,
      createdAt: Math.max(...watching.map(addedAt)),
      actionHref: '/watchlist',
      actionLabel: 'Continue now',
    });
  }

  watchedWithoutFeedback.slice(0, 3).forEach((item) => {
    notifications.push({
      id: `rate-movie-${item.id}`,
      title: 'Add your rating',
      message: `You marked ${item.title} as watched. Add a rating or review to improve picks.`,
      createdAt: addedAt(item),
      actionHref: `/movie/${item.id}`,
      actionLabel: 'Rate movie',
    });
  });

  return notifications.sort((left, right) => right.createdAt - left.createdAt);
}

function buildStateFromProfile(
  profile: SessionProfile | null,
): DashboardState {
  if (!profile) {
    return defaultState;
  }

  return {
    ...defaultState,
    isAuthenticated: true,
    userId: profile.id,
    accountName: profile.displayName,
    email: profile.email,
    role: profile.role,
    plan: profile.plan,
  };
}

function toManagedAccount(profile: Profile): ManagedAccount {
  return {
    id: profile.id,
    name: profile.display_name?.trim() || profile.email || 'Unknown user',
    email: profile.email ?? '',
    role: profile.role,
    plan: profile.plan === 'adfree' ? 'ad_free' : 'free',
    createdAt: new Date(profile.created_at).getTime(),
  };
}

function getAuthErrorMessage(message: string) {
  const normalized = message.toLowerCase();

  if (normalized.includes('invalid login credentials')) {
    return 'Incorrect email or password.';
  }

  if (normalized.includes('already registered')) {
    return 'An account with this email already exists. Log in instead.';
  }

  if (normalized.includes('email not confirmed')) {
    return 'Confirm your email before logging in.';
  }

  if (normalized.includes('password should be at least')) {
    return 'Password must be at least 6 characters.';
  }

  return message;
}

async function fetchSessionProfile(user: User): Promise<SessionProfile> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    console.error(
      `[auth] Failed to load profile for ${user.id}: ${error.message}`,
      error,
    );
  }

  if (data) {
    return toSessionProfile(data);
  }

  const metadataName = user.user_metadata?.display_name;

  return {
    id: user.id,
    email: user.email ?? '',
    displayName:
      typeof metadataName === 'string' && metadataName.trim()
        ? metadataName.trim()
        : (user.email?.split('@')[0] ?? 'Movie fan'),
    role: 'user',
    plan: 'free',
  };
}

function buildGenreIds(movies: WatchlistItem[]) {
  const counts = new Map<number, number>();

  movies.forEach((movie) => {
    movie.genres.forEach((genre) => {
      counts.set(
        genre.id,
        (counts.get(genre.id) ?? 0) +
          ((movie.myRating ?? 0) >= 7 || movie.status === 'watched' ? 2 : 1),
      );
    });
  });

  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([id]) => id)
    .slice(0, 3);
}

function useMovieOrbitStore(initialProfile: SessionProfile | null) {
  const [state, setState] = useState<DashboardState>(() =>
    buildStateFromProfile(initialProfile),
  );
  const [managedAccounts, setManagedAccounts] = useState<ManagedAccount[]>([]);
  const [mounted, setMounted] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState<
    string[]
  >([]);
  const [lastNotificationSeenAt, setLastNotificationSeenAt] = useState(0);
  const [recommendations, setRecommendations] = useState<MovieResult[]>([]);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [watchParties, setWatchParties] = useState<WatchParty[]>([]);
  const [homeRecommendations, setHomeRecommendations] = useState<
    HomeRecommendation[]
  >([]);
  const [watchlistLoading, setWatchlistLoading] = useState(
    Boolean(initialProfile),
  );
  const [watchlistError, setWatchlistError] = useState<string | null>(null);
  const watchlistRequestRef = useRef(0);

  const loadWatchlist = useCallback(async () => {
    const requestId = ++watchlistRequestRef.current;
    setWatchlistLoading(true);
    setWatchlistError(null);

    try {
      const response = await fetch('/api/watchlist', { cache: 'no-store' });

      if (watchlistRequestRef.current !== requestId) {
        return;
      }

      if (response.status === 401) {
        setState((current) => ({ ...current, watchlist: [] }));
        return;
      }

      const payload = (await response.json()) as {
        items?: WatchlistItemDto[];
        error?: string;
      };

      if (watchlistRequestRef.current !== requestId) {
        return;
      }

      if (!response.ok) {
        throw new Error(payload.error ?? 'Could not load your watchlist.');
      }

      setState((current) => ({
        ...current,
        watchlist: (payload.items ?? []).map(toWatchlistItem),
      }));
    } catch (error) {
      if (watchlistRequestRef.current === requestId) {
        setWatchlistError(
          error instanceof Error
            ? error.message
            : 'Could not load your watchlist.',
        );
      }
    } finally {
      if (watchlistRequestRef.current === requestId) {
        setWatchlistLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    // Remove legacy demo-auth records from browsers that used the old flow.
    window.localStorage.removeItem('movie-orbit-accounts');
    window.localStorage.removeItem('movie-orbit-pending-signup-plan');
    window.localStorage.removeItem('movie-orbit-dashboard-state');
    window.localStorage.removeItem(ACCOUNT_DATA_KEY);

    setWatchParties(loadWatchParties());
    setHomeRecommendations(loadHomeRecommendations());
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      return;
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setState(defaultState);
        setManagedAccounts([]);
        return;
      }

      const user = session.user;

      // Supabase holds its auth lock during this callback, so defer the
      // profile query until after the callback returns.
      window.setTimeout(() => {
        void (async () => {
          const profile = await fetchSessionProfile(user);
          setState(buildStateFromProfile(profile));
        })();
      }, 0);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    if (!state.isAuthenticated || !state.userId) {
      watchlistRequestRef.current += 1;
      setWatchlistLoading(false);
      setWatchlistError(null);
      setState((current) =>
        current.watchlist.length === 0
          ? current
          : { ...current, watchlist: [] },
      );
      return;
    }

    void loadWatchlist();
  }, [mounted, state.isAuthenticated, state.userId, loadWatchlist]);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    if (!state.isAuthenticated) {
      setManagedAccounts([]);
      return;
    }

    if (state.role !== 'admin' && state.role !== 'moderator') {
      setManagedAccounts([]);
      return;
    }

    let active = true;

    void (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (active && data) {
        setManagedAccounts(data.map(toManagedAccount));
      }
    })();

    return () => {
      active = false;
    };
  }, [mounted, state.isAuthenticated, state.role]);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    if (!state.isAuthenticated || !state.email) {
      setDismissedNotificationIds([]);
      setLastNotificationSeenAt(0);
      return;
    }

    const prefs = getNotificationPrefs(state.email);
    setDismissedNotificationIds(prefs.dismissedIds);
    setLastNotificationSeenAt(prefs.lastSeenAt);
  }, [mounted, state.isAuthenticated, state.email]);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    saveWatchParties(watchParties);
  }, [mounted, watchParties]);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    saveHomeRecommendations(homeRecommendations);
  }, [mounted, homeRecommendations]);

  useEffect(() => {
    if (!mounted || !state.isAuthenticated || !state.email) {
      return;
    }

    persistNotificationPrefs(state.email, {
      dismissedIds: dismissedNotificationIds,
      lastSeenAt: lastNotificationSeenAt,
    });
  }, [
    mounted,
    state.isAuthenticated,
    state.email,
    dismissedNotificationIds,
    lastNotificationSeenAt,
  ]);

  const favoriteGenres = useMemo(
    () => buildGenreIds(state.watchlist),
    [state.watchlist],
  );
  const watchedCount = state.watchlist.filter(
    (item) => item.status === 'watched',
  ).length;
  const watchingCount = state.watchlist.filter(
    (item) => item.status === 'watching',
  ).length;
  const planCount = state.watchlist.filter(
    (item) => item.status === 'plan',
  ).length;
  const averageRating = useMemo(() => {
    const rated = state.watchlist.filter(
      (movie) => typeof movie.myRating === 'number',
    );

    if (!rated.length) {
      return 0;
    }

    const total = rated.reduce((sum, movie) => sum + (movie.myRating ?? 0), 0);
    return total / rated.length;
  }, [state.watchlist]);
  const genreKey = useMemo(() => favoriteGenres.join(','), [favoriteGenres]);
  const generatedNotifications = useMemo(
    () => buildWatchlistNotifications(state.watchlist),
    [state.watchlist],
  );
  const notifications = useMemo(
    () =>
      generatedNotifications.filter(
        (item) => !dismissedNotificationIds.includes(item.id),
      ),
    [generatedNotifications, dismissedNotificationIds],
  );
  const unreadNotificationCount = useMemo(
    () =>
      notifications.filter((item) => item.createdAt > lastNotificationSeenAt)
        .length,
    [notifications, lastNotificationSeenAt],
  );

  useEffect(() => {
    let ignore = false;

    async function loadRecommendations() {
      if (!genreKey) {
        setRecommendations([]);
        return;
      }

      try {
        setRecommendationsLoading(true);
        const response = await fetch(`/api/tmdb/discover?genres=${genreKey}`);
        const payload = (await response.json()) as {
          results?: MovieResult[];
          error?: string;
        };

        if (!response.ok) {
          throw new Error(payload.error ?? 'Failed to load recommendations.');
        }

        if (!ignore) {
          setRecommendations(payload.results ?? []);
        }
      } catch {
        if (!ignore) {
          setRecommendations([]);
        }
      } finally {
        if (!ignore) {
          setRecommendationsLoading(false);
        }
      }
    }

    loadRecommendations();

    return () => {
      ignore = true;
    };
  }, [genreKey]);

  function redirectToLogin() {
    const next = `${window.location.pathname}${window.location.search}`;
    window.location.href = `/login?next=${encodeURIComponent(next)}`;
  }

  async function addMovieToWatchlist(
    movie: MovieResult,
  ): Promise<{ ok: boolean; message: string }> {
    if (!state.isAuthenticated) {
      redirectToLogin();
      return { ok: false, message: 'Log in to build your watchlist.' };
    }

    const exists = state.watchlist.some((item) => item.id === movie.id);
    if (exists) {
      setNotification(`${movie.title} is already in your watchlist.`);
      return { ok: false, message: 'Already in your watchlist.' };
    }

    try {
      setNotification(`Adding ${movie.title}...`);
      const response = await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tmdbId: movie.id }),
      });

      if (response.status === 401) {
        redirectToLogin();
        return { ok: false, message: 'Log in to build your watchlist.' };
      }

      const payload = (await response.json()) as {
        item?: WatchlistItemDto;
        error?: string;
      };

      if (!response.ok || !payload.item) {
        throw new Error(payload.error ?? 'Could not add this movie.');
      }

      const added = toWatchlistItem(payload.item);
      setWatchlistError(null);
      setState((current) => ({
        ...current,
        watchlist: [added, ...current.watchlist],
      }));
      setNotification(`${movie.title} was added to your watchlist.`);
      return { ok: true, message: 'Added to your watchlist.' };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unexpected error.';
      setWatchlistError(message);
      setNotification(message);
      return { ok: false, message };
    }
  }

  async function updateWatchlistItem(
    id: number,
    patch: { status?: WatchStatus; notes?: string },
  ): Promise<{ ok: boolean; message: string }> {
    if (!state.isAuthenticated) {
      redirectToLogin();
      return { ok: false, message: 'Log in to update your watchlist.' };
    }

    try {
      const response = await fetch('/api/watchlist', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tmdbId: id, ...patch }),
      });

      if (response.status === 401) {
        redirectToLogin();
        return { ok: false, message: 'Log in to update your watchlist.' };
      }

      const payload = (await response.json()) as {
        item?: WatchlistItemDto;
        error?: string;
      };

      if (!response.ok || !payload.item) {
        throw new Error(payload.error ?? 'Could not update this movie.');
      }

      const updated = toWatchlistItem(payload.item);
      setWatchlistError(null);
      setState((current) => ({
        ...current,
        watchlist: current.watchlist.map((item) =>
          item.id === id ? updated : item,
        ),
      }));
      return { ok: true, message: 'Watchlist updated.' };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unexpected error.';
      setWatchlistError(message);
      return { ok: false, message };
    }
  }

  async function removeWatchlistItem(
    id: number,
  ): Promise<{ ok: boolean; message: string }> {
    if (!state.isAuthenticated) {
      redirectToLogin();
      return { ok: false, message: 'Log in to update your watchlist.' };
    }

    try {
      const response = await fetch(`/api/watchlist?tmdb_id=${id}`, {
        method: 'DELETE',
      });

      if (response.status === 401) {
        redirectToLogin();
        return { ok: false, message: 'Log in to update your watchlist.' };
      }

      if (!response.ok && response.status !== 404) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(payload.error ?? 'Could not remove this movie.');
      }

      setWatchlistError(null);
      setState((current) => ({
        ...current,
        watchlist: current.watchlist.filter((item) => item.id !== id),
      }));
      return { ok: true, message: 'Removed from your watchlist.' };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Unexpected error.';
      setWatchlistError(message);
      return { ok: false, message };
    }
  }

  function createWatchParty(input: CreateWatchPartyInput) {
    if (!state.isAuthenticated || !state.email) {
      return { ok: false, message: 'Log in to create a watch party.' };
    }

    if (state.role !== 'user') {
      return {
        ok: false,
        message: 'Watch party is available for user accounts only.',
      };
    }

    if (!input.movieTitle.trim()) {
      return { ok: false, message: 'Pick a movie title for the party.' };
    }

    if (!input.scheduledAt) {
      return { ok: false, message: 'Choose a date and time for the party.' };
    }

    const party: WatchParty = {
      id: crypto.randomUUID(),
      code: generatePartyCode(),
      movieId: input.movieId,
      movieTitle: input.movieTitle.trim(),
      posterPath: input.posterPath ?? null,
      scheduledAt: input.scheduledAt,
      notes: input.notes.trim(),
      status: 'scheduled',
      hostEmail: state.email,
      hostName: state.accountName,
      guests: [
        {
          email: state.email,
          name: state.accountName,
          joinedAt: Date.now(),
        },
      ],
      createdAt: Date.now(),
    };

    setWatchParties((current) => [party, ...current]);
    setNotification(`Watch party created for ${party.movieTitle}.`);

    return { ok: true, message: `Party code ${party.code}` };
  }

  function joinWatchParty(code: string) {
    if (!state.isAuthenticated || !state.email) {
      return { ok: false, message: 'Log in to join a watch party.' };
    }

    if (state.role !== 'user') {
      return {
        ok: false,
        message: 'Watch party is available for user accounts only.',
      };
    }

    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode) {
      return { ok: false, message: 'Enter a party code.' };
    }

    const party = watchParties.find((item) => item.code === normalizedCode);
    if (!party) {
      return { ok: false, message: 'Party code not found.' };
    }

    const alreadyJoined = party.guests.some(
      (guest) => guest.email === state.email,
    );

    if (alreadyJoined) {
      return { ok: false, message: 'You are already in this party.' };
    }

    setWatchParties((current) =>
      current.map((item) =>
        item.id === party.id
          ? {
              ...item,
              guests: [
                ...item.guests,
                {
                  email: state.email,
                  name: state.accountName,
                  joinedAt: Date.now(),
                },
              ],
            }
          : item,
      ),
    );

    setNotification(`Joined watch party ${party.code}.`);
    return { ok: true, message: `Joined ${party.movieTitle}.` };
  }

  function updateWatchPartyStatus(id: string, status: WatchPartyStatus) {
    if (!state.isAuthenticated || !state.email) {
      return { ok: false, message: 'Log in to manage a watch party.' };
    }

    if (state.role !== 'user') {
      return {
        ok: false,
        message: 'Watch party is available for user accounts only.',
      };
    }

    const party = watchParties.find((item) => item.id === id);
    if (!party) {
      return { ok: false, message: 'Watch party not found.' };
    }

    if (party.hostEmail !== state.email) {
      return { ok: false, message: 'Only the host can update this party.' };
    }

    setWatchParties((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              status,
            }
          : item,
      ),
    );

    return { ok: true, message: `Party marked ${status}.` };
  }

  function leaveWatchParty(id: string) {
    if (!state.isAuthenticated || !state.email) {
      return { ok: false, message: 'Log in to leave a watch party.' };
    }

    if (state.role !== 'user') {
      return {
        ok: false,
        message: 'Watch party is available for user accounts only.',
      };
    }

    const party = watchParties.find((item) => item.id === id);
    if (!party) {
      return { ok: false, message: 'Watch party not found.' };
    }

    if (party.hostEmail === state.email) {
      return { ok: false, message: 'Hosts should end the party instead.' };
    }

    setWatchParties((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              guests: item.guests.filter(
                (guest) => guest.email !== state.email,
              ),
            }
          : item,
      ),
    );

    return { ok: true, message: 'Left the party.' };
  }

  function addHomeRecommendation(title: string, note: string) {
    if (!state.isAuthenticated || !state.email) {
      return { ok: false, message: 'Log in to add homepage recommendations.' };
    }

    const isStaff = state.role === 'admin' || state.role === 'moderator';
    if (!isStaff) {
      return {
        ok: false,
        message: 'Only admin or moderator accounts can add homepage picks.',
      };
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      return { ok: false, message: 'Enter a movie title.' };
    }

    const exists = homeRecommendations.some(
      (item) => item.title.toLowerCase() === trimmedTitle.toLowerCase(),
    );
    if (exists) {
      return { ok: false, message: 'This title is already in homepage picks.' };
    }

    const recommendation: HomeRecommendation = {
      id: crypto.randomUUID(),
      title: trimmedTitle,
      note: note.trim(),
      createdAt: Date.now(),
      createdByEmail: state.email,
      createdByName: state.accountName,
    };

    setHomeRecommendations((current) => [recommendation, ...current]);
    setNotification(`${trimmedTitle} added to homepage recommendations.`);

    return { ok: true, message: 'Homepage recommendation added.' };
  }

  function removeHomeRecommendation(id: string) {
    if (!state.isAuthenticated || !state.email) {
      return {
        ok: false,
        message: 'Log in to remove homepage recommendations.',
      };
    }

    const isStaff = state.role === 'admin' || state.role === 'moderator';
    if (!isStaff) {
      return {
        ok: false,
        message: 'Only admin or moderator accounts can remove homepage picks.',
      };
    }

    setHomeRecommendations((current) =>
      current.filter((item) => item.id !== id),
    );

    return { ok: true, message: 'Homepage recommendation removed.' };
  }

  async function updateAccountRole(email: string, role: Role) {
    if (!state.isAuthenticated || !state.userId) {
      return { ok: false, message: 'Log in to manage account roles.' };
    }

    if (state.role !== 'admin') {
      return {
        ok: false,
        message: 'Only admin accounts can update user and staff roles.',
      };
    }

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return { ok: false, message: 'Select a valid account email.' };
    }

    const accountToUpdate = managedAccounts.find(
      (account) => normalizeEmail(account.email) === normalizedEmail,
    );

    if (!accountToUpdate) {
      return { ok: false, message: 'Account not found.' };
    }

    if (accountToUpdate.id === state.userId) {
      return {
        ok: false,
        message: 'Admin role for your active account cannot be changed here.',
      };
    }

    if (accountToUpdate.role === role) {
      return { ok: false, message: 'Account already has this role.' };
    }

    const { error } = await supabase.rpc('set_user_role', {
      target_id: accountToUpdate.id,
      new_role: role,
    });

    if (error) {
      return { ok: false, message: getAuthErrorMessage(error.message) };
    }

    setManagedAccounts((current) =>
      current.map((account) =>
        account.id === accountToUpdate.id ? { ...account, role } : account,
      ),
    );

    setNotification(
      `${accountToUpdate.name} role updated to ${role.replace('_', ' ')}.`,
    );

    return { ok: true, message: `${accountToUpdate.name} is now ${role}.` };
  }

  function dismissNotification(id: string) {
    setDismissedNotificationIds((current) =>
      current.includes(id) ? current : [...current, id],
    );
  }

  function clearNotifications() {
    setDismissedNotificationIds((current) => [
      ...new Set([
        ...current,
        ...generatedNotifications.map((item) => item.id),
      ]),
    ]);
    setLastNotificationSeenAt(Date.now());
  }

  function markNotificationsSeen() {
    setLastNotificationSeenAt(Date.now());
  }

  async function signIn(email: string, password: string) {
    if (!isSupabaseConfigured) {
      return {
        ok: false,
        message:
          'Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.',
      };
    }

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      return { ok: false, message: 'Enter email and password.' };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });

    if (error) {
      return { ok: false, message: getAuthErrorMessage(error.message) };
    }

    if (data.user) {
      const profile = await fetchSessionProfile(data.user);
      setState(buildStateFromProfile(profile));
    }

    return { ok: true, message: 'Signed in.' };
  }

  async function signUp(
    name: string,
    email: string,
    password: string,
    plan?: PlanTier,
  ) {
    if (!isSupabaseConfigured) {
      return {
        ok: false,
        message:
          'Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.',
      };
    }

    const displayName = name.trim();
    const trimmedEmail = email.trim();

    if (!displayName) {
      return { ok: false, message: 'Enter your display name.' };
    }

    if (!trimmedEmail.includes('@')) {
      return { ok: false, message: 'Enter a valid email address.' };
    }

    if (password.length < 6) {
      return { ok: false, message: 'Password must be at least 6 characters.' };
    }

    const { data, error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: {
        data: {
          display_name: displayName,
        },
      },
    });

    if (error) {
      return { ok: false, message: getAuthErrorMessage(error.message) };
    }

    if (!data.session) {
      return {
        ok: true,
        message:
          'Account created. Check your email to confirm it, then log in and choose a plan.',
      };
    }

    if (plan === 'ad_free') {
      await supabase.rpc('set_my_plan', {
        new_plan: 'adfree',
      });
    }

    if (data.user) {
      const profile = await fetchSessionProfile(data.user);
      setState(buildStateFromProfile(profile));
    }

    return { ok: true, message: 'Account created.' };
  }

  async function signOut() {
    await supabase.auth.signOut();
    watchlistRequestRef.current += 1;
    setState(defaultState);
    setManagedAccounts([]);
    setDismissedNotificationIds([]);
    setLastNotificationSeenAt(0);
    setWatchlistError(null);
    setWatchlistLoading(false);
  }

  async function changePlan(plan: PlanTier) {
    if (!isSupabaseConfigured) {
      return {
        ok: false,
        message:
          'Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local.',
      };
    }

    if (!state.isAuthenticated) {
      return { ok: false, message: 'Log in before changing your plan.' };
    }

    const databasePlan = plan === 'ad_free' ? 'adfree' : 'free';
    const { error } = await supabase.rpc('set_my_plan', {
      new_plan: databasePlan,
    });

    if (error) {
      return { ok: false, message: getAuthErrorMessage(error.message) };
    }

    setState((current) => ({ ...current, plan }));
    setNotification(
      plan === 'ad_free'
        ? 'Ad-free plan activated successfully.'
        : 'Switched to the Free plan.',
    );

    return {
      ok: true,
      message:
        plan === 'ad_free'
          ? 'Demo checkout complete. Ad-free is now active.'
          : 'Your plan is now Free.',
    };
  }

  return {
    state,
    signIn,
    signUp,
    signOut,
    changePlan,
    mounted,
    notification,
    setNotification,
    recommendations,
    recommendationsLoading,
    favoriteGenres,
    watchedCount,
    watchingCount,
    planCount,
    averageRating,
    watchlistLoading,
    watchlistError,
    refreshWatchlist: loadWatchlist,
    homeRecommendations,
    managedAccounts,
    updateAccountRole,
    addHomeRecommendation,
    removeHomeRecommendation,
    watchParties,
    createWatchParty,
    joinWatchParty,
    updateWatchPartyStatus,
    leaveWatchParty,
    notifications,
    unreadNotificationCount,
    dismissNotification,
    clearNotifications,
    markNotificationsSeen,
    addMovieToWatchlist,
    updateWatchlistItem,
    removeWatchlistItem,
  };
}

type MovieOrbitStore = ReturnType<typeof useMovieOrbitStore>;

const MovieOrbitContext = createContext<MovieOrbitStore | null>(null);

export function MovieOrbitProvider({
  children,
  initialProfile,
}: {
  children: ReactNode;
  initialProfile: SessionProfile | null;
}) {
  const store = useMovieOrbitStore(initialProfile);

  return (
    <MovieOrbitContext.Provider value={store}>
      {children}
    </MovieOrbitContext.Provider>
  );
}

export function useMovieOrbitState() {
  const context = useContext(MovieOrbitContext);

  if (!context) {
    throw new Error(
      'useMovieOrbitState must be used inside MovieOrbitProvider.',
    );
  }

  return context;
}
