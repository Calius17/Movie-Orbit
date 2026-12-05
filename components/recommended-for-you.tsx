'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  Check,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
} from 'lucide-react';

import { useMovieOrbitState } from '@/components/movie-orbit-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type {
  RecommendationResult,
  RecommendationsResponse,
} from '@/lib/recommendations';

function yearLabel(releaseDate: string) {
  if (!releaseDate) {
    return 'TBA';
  }

  const date = new Date(releaseDate);
  return Number.isNaN(date.getTime()) ? 'TBA' : String(date.getFullYear());
}

function ratingLabel(rating: number) {
  return Number.isFinite(rating) ? rating.toFixed(1) : 'N/A';
}

function RecommendationSkeletonGrid() {
  return (
    <div
      className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
      aria-hidden='true'
    >
      {Array.from({ length: 8 }, (_, index) => (
        <Card
          key={index}
          className='overflow-hidden border-white/10 bg-white/5'
        >
          <div className='aspect-[2/3] animate-pulse bg-white/10' />
          <CardContent className='space-y-3 p-4'>
            <div className='h-4 w-3/4 animate-pulse rounded-full bg-white/10' />
            <div className='h-3 w-1/2 animate-pulse rounded-full bg-white/10' />
            <div className='h-8 w-full animate-pulse rounded-full bg-white/10' />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function RecommendedForYou() {
  const { state, addMovieToWatchlist } = useMovieOrbitState();
  const [recommendations, setRecommendations] = useState<
    RecommendationResult[]
  >([]);
  const [loading, setLoading] = useState(state.isAuthenticated);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [coldStart, setColdStart] = useState(false);
  const [addedIds, setAddedIds] = useState<number[]>([]);
  const [addingId, setAddingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!state.isAuthenticated) {
      setRecommendations([]);
      setLoading(false);
      setError(null);
      setHint(null);
      setColdStart(false);
      setAddedIds([]);
      setActionError(null);
      return;
    }

    let ignore = false;
    setLoading(true);
    setError(null);
    setActionError(null);

    void (async () => {
      try {
        const response = await fetch('/api/recommendations', {
          cache: 'no-store',
        });
        const payload = (await response.json().catch(() => ({}))) as Partial<
          RecommendationsResponse
        > & { error?: string };

        if (!response.ok) {
          throw new Error(
            payload.error ?? 'Could not load recommendations.',
          );
        }

        if (ignore) {
          return;
        }

        setRecommendations(payload.recommendations ?? []);
        setHint(payload.hint ?? null);
        setColdStart(Boolean(payload.coldStart));
      } catch (err) {
        if (ignore) {
          return;
        }

        setRecommendations([]);
        setHint(null);
        setColdStart(false);
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load recommendations.',
        );
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    })();

    return () => {
      ignore = true;
    };
  }, [state.isAuthenticated, state.userId, reloadKey]);

  async function handleAdd(movie: RecommendationResult) {
    setAddingId(movie.id);
    setActionError(null);

    const result = await addMovieToWatchlist(movie);
    setAddingId(null);

    if (result.ok || result.message.toLowerCase().includes('already')) {
      setAddedIds((current) =>
        current.includes(movie.id) ? current : [...current, movie.id],
      );
      return;
    }

    setActionError(result.message);
  }

  if (!state.isAuthenticated) {
    return null;
  }

  return (
    <section className='space-y-4'>
      <div className='flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4'>
        <div>
          <h2 className='text-xl font-semibold tracking-tight text-white sm:text-2xl lg:text-3xl'>
            Recommended for you
          </h2>
          <p className='mt-1 max-w-2xl text-sm leading-6 text-slate-400'>
            {coldStart
              ? 'Start with what is trending, then rate a few movies to personalise this list.'
              : 'Personal picks based on your watchlist, ratings and favourite genres.'}
          </p>
        </div>
        <Badge className='w-fit rounded-full border border-cyan-300/20 bg-cyan-500/10 text-cyan-100'>
          <Sparkles className='mr-1 h-3.5 w-3.5' />
          {coldStart ? 'Trending' : 'Personalised'}
        </Badge>
      </div>

      {coldStart && hint && !loading && recommendations.length > 0 ? (
        <p className='rounded-2xl border border-cyan-300/20 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-100'>
          {hint}
        </p>
      ) : null}

      {loading ? (
        <RecommendationSkeletonGrid />
      ) : error ? (
        <Card className='border-rose-400/20 bg-rose-500/5 text-rose-100'>
          <CardContent className='flex flex-col gap-3 p-5 text-sm sm:flex-row sm:items-center sm:justify-between'>
            <p>{error}</p>
            <Button
              type='button'
              variant='secondary'
              size='sm'
              onClick={() => setReloadKey((value) => value + 1)}
            >
              <RefreshCw className='h-4 w-4' />
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : recommendations.length === 0 ? (
        <Card className='border-white/10 bg-slate-950/85 text-white'>
          <CardContent className='space-y-3 p-6'>
            <div className='flex items-center gap-2 text-cyan-200'>
              <Sparkles className='h-4 w-4' />
              <p className='text-sm font-medium'>No recommendations yet</p>
            </div>
            <p className='max-w-2xl text-sm leading-6 text-slate-300'>
              {hint ??
                'Rate a few movies or add them to your watchlist to unlock personalised picks.'}
            </p>
            <div className='flex flex-wrap gap-3'>
              <Link
                href='/browse'
                className='inline-flex h-10 items-center justify-center rounded-full bg-white px-4 text-sm font-medium text-slate-950 transition hover:bg-slate-100'
              >
                Browse movies
              </Link>
              <Link
                href='/watchlist'
                className='inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/5 px-4 text-sm text-white transition hover:bg-white/10'
              >
                Open watchlist
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'>
            {recommendations.map((movie) => {
              const added = addedIds.includes(movie.id);
              const adding = addingId === movie.id;

              return (
                <Card
                  key={movie.id}
                  className='group overflow-hidden border-white/10 bg-white/5 text-white shadow-[0_20px_50px_rgba(0,0,0,0.25)] transition duration-300 hover:-translate-y-1 hover:border-cyan-300/30 hover:bg-white/10'
                >
                  <Link href={`/movie/${movie.id}`} className='block'>
                    <div className='relative aspect-[2/3] overflow-hidden bg-slate-900'>
                      {movie.posterPath ? (
                        <Image
                          src={`https://image.tmdb.org/t/p/w342${movie.posterPath}`}
                          alt={movie.title}
                          fill
                          sizes='(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw'
                          unoptimized
                          className='object-cover transition duration-500 group-hover:scale-105'
                        />
                      ) : (
                        <div className='absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950' />
                      )}
                      <div className='absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent' />
                      <div className='absolute inset-x-0 bottom-0 flex items-center gap-2 p-3 text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]'>
                        <Badge className='rounded-full border border-white/10 bg-black/65 px-2 py-0.5 text-[11px] text-white shadow-sm backdrop-blur'>
                          <Star className='mr-1 h-3 w-3 fill-current' />
                          {ratingLabel(movie.rating)}
                        </Badge>
                        <span className='rounded-full bg-black/45 px-2 py-0.5 text-[11px] text-white/90 backdrop-blur'>
                          {yearLabel(movie.releaseDate)}
                        </span>
                      </div>
                    </div>
                  </Link>

                  <CardContent className='space-y-3 p-4'>
                    <div>
                      <Link href={`/movie/${movie.id}`} className='block'>
                        <h3 className='line-clamp-2 text-sm font-semibold leading-snug transition group-hover:text-cyan-100 sm:text-[15px]'>
                          {movie.title}
                        </h3>
                      </Link>
                      <p className='mt-1 flex items-start gap-1.5 text-xs leading-5 text-cyan-200'>
                        <Sparkles className='mt-0.5 h-3.5 w-3.5 shrink-0' />
                        <span>{movie.reason}</span>
                      </p>
                    </div>

                    <Button
                      type='button'
                      size='sm'
                      variant={added ? 'secondary' : 'accent'}
                      className='w-full'
                      disabled={adding || added}
                      onClick={() => void handleAdd(movie)}
                    >
                      {adding ? (
                        <Loader2 className='h-4 w-4 animate-spin' />
                      ) : added ? (
                        <Check className='h-4 w-4' />
                      ) : (
                        <Plus className='h-4 w-4' />
                      )}
                      {adding
                        ? 'Adding...'
                        : added
                          ? 'In watchlist'
                          : 'Add to watchlist'}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {actionError ? (
            <p className='text-sm text-rose-300'>{actionError}</p>
          ) : null}
        </>
      )}
    </section>
  );
}
