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
      const timeoutId = window.setTimeout(() => {
        void (async () => {
          const profile = await fetchSessionProfile(user);
          setState(buildStateFromProfile(profile));
        })();
      }, 0);
      timeoutIds.push(timeoutId);
    });

    const timeoutIds: number[] = [];

    return () => {
      subscription.unsubscribe();
      for (const id of timeoutIds) {
        window.clearTimeout(id);
      }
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
    }
  }, [mounted, state.isAuthenticated, state.email]);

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
    managedAccounts,
    updateAccountRole,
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
