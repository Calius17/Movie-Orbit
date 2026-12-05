'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Loader2, Star, Trash2 } from 'lucide-react';

import { PageShell } from '@/components/page-shell';
import {
  type WatchStatus,
  type WatchlistItem,
  useMovieOrbitState,
} from '@/components/movie-orbit-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { WATCH_STATUS_LABELS, WATCH_STATUSES } from '@/lib/watchlist';

function formatRuntime(runtime: number | null) {
  if (!runtime) return 'Runtime unknown';
  const hours = Math.floor(runtime / 60);
  const minutes = runtime % 60;
  return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
}

type UpdateWatchlist = (
  id: number,
  patch: { status?: WatchStatus; notes?: string },
) => Promise<{ ok: boolean; message: string }>;

type RemoveWatchlist = (
  id: number,
) => Promise<{ ok: boolean; message: string }>;

function WatchlistCard({
  movie,
  canStartParty,
  onUpdate,
  onRemove,
}: {
  movie: WatchlistItem;
  canStartParty: boolean;
  onUpdate: UpdateWatchlist;
  onRemove: RemoveWatchlist;
}) {
  const [notesDraft, setNotesDraft] = useState(movie.notes);
  const [busy, setBusy] = useState<'status' | 'notes' | 'remove' | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleStatusChange(status: WatchStatus) {
    setBusy('status');
    const result = await onUpdate(movie.id, { status });
    setBusy(null);
    setFeedback(result.message);
  }

  async function handleSaveNotes() {
    setBusy('notes');
    const result = await onUpdate(movie.id, { notes: notesDraft });
    setBusy(null);
    setFeedback(result.message);
  }

  async function handleRemove() {
    setBusy('remove');
    const result = await onRemove(movie.id);
    setBusy(null);
    setFeedback(result.message);
  }

  return (
    <Card className='overflow-hidden border-white/10 bg-slate-950/85 text-white'>
      <div className='aspect-[16/10] bg-slate-900'>
        {movie.posterPath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`https://image.tmdb.org/t/p/w342${movie.posterPath}`}
            alt={movie.title}
            className='h-full w-full object-cover'
          />
        ) : null}
      </div>
      <CardContent className='space-y-4 p-4'>
        <div className='flex items-start justify-between gap-3'>
          <div>
            <Link
              href={`/movie/${movie.id}`}
              className='text-lg font-semibold leading-tight hover:text-cyan-200'
            >
              {movie.title}
            </Link>
            <p className='text-xs text-slate-400'>
              {formatRuntime(movie.runtimeMinutes)}
              {movie.genres.length
                ? ` · ${movie.genres
                    .slice(0, 2)
                    .map((genre) => genre.name)
                    .join(', ')}`
                : ''}
            </p>
          </div>
          <Badge variant='accent'>{WATCH_STATUS_LABELS[movie.status]}</Badge>
        </div>

        <div className='flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-3 py-2'>
          <span className='text-xs uppercase tracking-[0.18em] text-slate-400'>
            Your rating
          </span>
          <span className='inline-flex items-center gap-1 text-sm text-amber-200'>
            <Star className='h-3.5 w-3.5 fill-current' />
            {movie.myRating === null ? 'Not rated' : `${movie.myRating} / 10`}
          </span>
        </div>

        <div className='space-y-3'>
          <Select
            value={movie.status}
            disabled={busy !== null}
            onChange={(event) =>
              void handleStatusChange(event.target.value as WatchStatus)
            }
          >
            {WATCH_STATUSES.map((status) => (
              <option key={status} value={status}>
                {WATCH_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>

          <Textarea
            value={notesDraft}
            maxLength={2000}
            disabled={busy !== null}
            onChange={(event) => setNotesDraft(event.target.value)}
            placeholder='Private notes: where you paused, who recommended it, and so on.'
          />

          <div className='flex flex-wrap gap-2'>
            <Button
              type='button'
              variant='secondary'
              size='sm'
              onClick={() => void handleSaveNotes()}
              disabled={busy !== null || notesDraft === movie.notes}
            >
              {busy === 'notes' ? 'Saving...' : 'Save notes'}
            </Button>
            <Link
              href={`/movie/${movie.id}`}
              className='inline-flex h-9 items-center justify-center rounded-full border border-cyan-300/20 bg-cyan-500/10 px-4 text-sm text-cyan-100 transition hover:bg-cyan-500/15'
            >
              {movie.myRating === null ? 'Rate & review' : 'Edit review'}
            </Link>
            {canStartParty ? (
              <Link
                href={`/party?movieId=${movie.id}`}
                className='inline-flex h-9 items-center justify-center rounded-full border border-white/10 bg-white/5 px-4 text-sm text-slate-200 transition hover:bg-white/10'
              >
                Start party
              </Link>
            ) : null}
            <Button
              type='button'
              variant='ghost'
              size='sm'
              onClick={() => void handleRemove()}
              disabled={busy !== null}
            >
              <Trash2 className='h-4 w-4' />
              Remove
            </Button>
          </div>

          {feedback ? (
            <p className='text-xs text-slate-400'>{feedback}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function WatchlistClient() {
  const {
    state,
    updateWatchlistItem,
    removeWatchlistItem,
    watchedCount,
    watchingCount,
    planCount,
    averageRating,
    watchlistLoading,
    watchlistError,
    refreshWatchlist,
  } = useMovieOrbitState();

  if (!state.isAuthenticated) {
    return (
      <PageShell
        eyebrow='Watchlist'
        title='Sign in to keep your watchlist synced.'
        description='Your tracked movies and notes live behind your account instead of inside this browser.'
      >
        <div className='grid gap-4 lg:grid-cols-[0.95fr,1.05fr]'>
          <Card className='border-white/10 bg-slate-950/85 text-white'>
            <CardContent className='space-y-3 p-5 sm:p-6'>
              <p className='text-sm leading-6 text-slate-300'>
                Sign in or create an account to save watchlist items and keep
                your viewing progress across sessions.
              </p>
              <div className='flex flex-wrap gap-3'>
                <Link
                  href='/login?next=%2Fwatchlist'
                  className='inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/5 px-4 text-sm text-white transition hover:bg-white/10'
                >
                  Log in
                </Link>
                <Link
                  href='/signup'
                  className='inline-flex h-10 items-center justify-center rounded-full bg-white px-4 text-sm font-medium text-slate-950 transition hover:bg-slate-100'
                >
                  Sign up
                </Link>
              </div>
            </CardContent>
          </Card>

          <Card className='border-white/10 bg-slate-950/85 text-white'>
            <CardContent className='space-y-3 p-5 sm:p-6'>
              <p className='text-xs uppercase tracking-[0.18em] text-slate-400'>
                Clean sync
              </p>
              <p className='text-sm leading-6 text-slate-300'>
                Your watch history, ratings, reviews and notes stay private and
                synced to your profile.
              </p>
              <p className='text-sm text-slate-400'>
                No oversized panels, no clutter, just a focused account flow.
              </p>
            </CardContent>
          </Card>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell
      eyebrow='Watchlist'
      title='Your tracked movies, in a clean card layout.'
      description='Update statuses, notes and ratings without cramming everything into a single endless dashboard.'
    >
      <div className='grid gap-6 xl:grid-cols-[minmax(0,1fr),280px]'>
        <section className='space-y-4'>
          <div className='grid gap-3 sm:grid-cols-3'>
            {[
              { label: 'Watched', value: watchedCount },
              { label: 'Watching', value: watchingCount },
              { label: 'Plan to watch', value: planCount },
            ].map((item) => (
              <Card
                key={item.label}
                className='border-white/10 bg-slate-950/85 text-white'
              >
                <CardContent className='p-4'>
                  <p className='text-xs uppercase tracking-[0.18em] text-slate-400'>
                    {item.label}
                  </p>
                  <p className='mt-2 text-3xl font-semibold'>{item.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {watchlistLoading ? (
            <Card className='border-white/10 bg-slate-950/85 text-white'>
              <CardContent className='flex items-center gap-2 p-6 text-sm text-slate-300'>
                <Loader2 className='h-4 w-4 animate-spin' />
                Loading your watchlist...
              </CardContent>
            </Card>
          ) : watchlistError ? (
            <Card className='border-rose-400/20 bg-rose-500/5 text-rose-100'>
              <CardContent className='space-y-3 p-6 text-sm'>
                <p>{watchlistError}</p>
                <Button
                  type='button'
                  variant='secondary'
                  onClick={() => void refreshWatchlist()}
                >
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : state.watchlist.length === 0 ? (
            <Card className='border-white/10 bg-slate-950/85 text-white'>
              <CardContent className='p-6 text-sm text-slate-300'>
                Your watchlist is empty. Go to{' '}
                <Link href='/browse' className='text-cyan-200 underline'>
                  Browse
                </Link>{' '}
                and save a movie to start tracking.
              </CardContent>
            </Card>
          ) : (
            <div className='grid gap-4 md:grid-cols-2 2xl:grid-cols-3'>
              {state.watchlist.map((movie) => (
                <WatchlistCard
                  key={`${movie.id}:${movie.notes}`}
                  movie={movie}
                  canStartParty={state.role === 'user'}
                  onUpdate={updateWatchlistItem}
                  onRemove={removeWatchlistItem}
                />
              ))}
            </div>
          )}
        </section>

        <aside className='space-y-4'>
          <Card className='overflow-hidden border-slate-950/10 bg-slate-950 text-white'>
            <CardContent className='space-y-3 p-5'>
              <p className='text-xs uppercase tracking-[0.18em] text-white/60'>
                Rating average
              </p>
              <p className='text-4xl font-semibold'>
                {averageRating > 0 ? averageRating.toFixed(1) : '—'}
              </p>
              <p className='text-sm text-slate-300'>
                Based on the ratings you published for your tracked movies.
              </p>
            </CardContent>
          </Card>

          <Card className='border-white/10 bg-slate-950/85 text-white'>
            <CardContent className='space-y-3 p-5 text-sm text-slate-300'>
              <p className='font-medium text-white'>Watchlist workflow</p>
              <p>1. Add a movie from Browse or its detail page.</p>
              <p>2. Move its status as you watch.</p>
              <p>3. Rate and review from the movie page; notes stay on this card.</p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </PageShell>
  );
}
