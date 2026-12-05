'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Star, Trash2 } from 'lucide-react';

import { useMovieOrbitState } from '@/components/movie-orbit-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { REVIEW_BODY_MAX, type ReviewDto } from '@/lib/reviews';

type ReviewListPayload = {
  reviews?: ReviewDto[];
  mine?: ReviewDto | null;
  average?: number | null;
  count?: number;
  error?: string;
};

const ratingOptions = Array.from({ length: 10 }, (_, index) => index + 1);

function formatReviewDate(value: string) {
  if (!value) {
    return '';
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
  }).format(new Date(value));
}

export function MovieReviews({
  tmdbId,
  movieTitle,
  onReviewSaved,
}: {
  tmdbId: number;
  movieTitle: string;
  onReviewSaved?: () => void;
}) {
  const { state, refreshWatchlist } = useMovieOrbitState();
  const [reviews, setReviews] = useState<ReviewDto[]>([]);
  const [mine, setMine] = useState<ReviewDto | null>(null);
  const [average, setAverage] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/reviews?tmdb_id=${tmdbId}`, {
        cache: 'no-store',
      });
      const payload = (await response.json()) as ReviewListPayload;

      if (!response.ok) {
        throw new Error(payload.error ?? 'Could not load reviews.');
      }

      setReviews(payload.reviews ?? []);
      setMine(payload.mine ?? null);
      setAverage(payload.average ?? null);
      setCount(payload.count ?? 0);
      setRating(payload.mine?.rating ?? 0);
      setBody(payload.mine?.body ?? '');
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Could not load reviews.',
      );
    } finally {
      setLoading(false);
    }
  }, [tmdbId]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  function redirectToLogin() {
    const next = `${window.location.pathname}${window.location.search}`;
    window.location.href = `/login?next=${encodeURIComponent(next)}`;
  }

  async function handleSubmit() {
    setFormError(null);
    setFeedback(null);

    if (!state.isAuthenticated) {
      redirectToLogin();
      return;
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 10) {
      setFormError('Choose a rating from 1 to 10.');
      return;
    }

    if (body.length > REVIEW_BODY_MAX) {
      setFormError(`Review text must be ${REVIEW_BODY_MAX} characters or fewer.`);
      return;
    }

    setSaving(true);

    try {
      const response = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tmdbId,
          title: movieTitle,
          rating,
          body,
        }),
      });

      if (response.status === 401) {
        redirectToLogin();
        return;
      }

      const payload = (await response.json()) as {
        review?: ReviewDto;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? 'Could not save your review.');
      }

      setFeedback(payload.review?.isHidden ? 'Saved. A moderator hid this review.' : 'Review saved.');
      await loadReviews();
      await refreshWatchlist();
      onReviewSaved?.();
    } catch (saveError) {
      setFormError(
        saveError instanceof Error
          ? saveError.message
          : 'Could not save your review.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!mine) {
      return;
    }

    if (!state.isAuthenticated) {
      redirectToLogin();
      return;
    }

    setFormError(null);
    setFeedback(null);
    setDeleting(true);

    try {
      const response = await fetch(`/api/reviews?id=${mine.id}`, {
        method: 'DELETE',
      });

      if (response.status === 401) {
        redirectToLogin();
        return;
      }

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? 'Could not delete your review.');
      }

      setFeedback('Review deleted.');
      await loadReviews();
      await refreshWatchlist();
      onReviewSaved?.();
    } catch (deleteError) {
      setFormError(
        deleteError instanceof Error
          ? deleteError.message
          : 'Could not delete your review.',
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Card className='border-white/10 bg-slate-950/85 text-white'>
      <CardContent className='space-y-5 p-5 sm:p-6'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div>
            <h2 className='text-2xl font-semibold tracking-tight'>
              Ratings & reviews
            </h2>
            <p className='mt-1 text-sm text-slate-400'>
              Public ratings from Movie Orbit members.
            </p>
          </div>
          <div className='flex items-center gap-2'>
            <Badge variant='secondary'>
              {count} review{count === 1 ? '' : 's'}
            </Badge>
            <Badge variant='accent'>
              <Star className='mr-1 h-3.5 w-3.5 fill-current' />
              {average === null ? 'No ratings yet' : `${average.toFixed(1)} / 10`}
            </Badge>
          </div>
        </div>

        <div className='space-y-3 rounded-3xl border border-white/10 bg-white/5 p-4'>
          <p className='text-sm font-semibold'>
            {mine ? 'Your rating' : 'Rate this movie'}
          </p>

          <div className='grid gap-3 sm:grid-cols-[160px,minmax(0,1fr)]'>
            <label className='block space-y-2'>
              <span className='text-xs uppercase tracking-[0.18em] text-slate-400'>
                Your rating
              </span>
              <Select
                value={rating ? String(rating) : ''}
                disabled={saving}
                onChange={(event) => setRating(Number(event.target.value))}
              >
                <option value=''>Choose</option>
                {ratingOptions.map((value) => (
                  <option key={value} value={value}>
                    {value} / 10
                  </option>
                ))}
              </Select>
            </label>

            <label className='block space-y-2'>
              <span className='text-xs uppercase tracking-[0.18em] text-slate-400'>
                Your review
              </span>
              <Textarea
                value={body}
                maxLength={REVIEW_BODY_MAX}
                disabled={saving}
                onChange={(event) => setBody(event.target.value)}
                placeholder='Share a spoiler-free take or a full review.'
              />
              <span className='block text-right text-xs text-slate-500'>
                {body.length} / {REVIEW_BODY_MAX}
              </span>
            </label>
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            <Button
              type='button'
              variant='accent'
              onClick={() => void handleSubmit()}
              disabled={saving || deleting}
            >
              {saving
                ? 'Saving...'
                : mine
                  ? 'Update review'
                  : 'Publish review'}
            </Button>
            {mine ? (
              <Button
                type='button'
                variant='outline'
                onClick={() => void handleDelete()}
                disabled={saving || deleting}
              >
                <Trash2 className='h-4 w-4' />
                {deleting ? 'Deleting...' : 'Delete review'}
              </Button>
            ) : null}
            {!state.isAuthenticated ? (
              <span className='text-xs text-slate-400'>
                Publishing will take you to the login page.
              </span>
            ) : null}
          </div>

          {formError ? (
            <p className='text-sm text-rose-300'>{formError}</p>
          ) : null}
          {feedback ? (
            <p className='text-sm text-emerald-300'>{feedback}</p>
          ) : null}
        </div>

        {loading ? (
          <p className='flex items-center gap-2 text-sm text-slate-300'>
            <Loader2 className='h-4 w-4 animate-spin' />
            Loading reviews...
          </p>
        ) : error ? (
          <div className='space-y-2 rounded-2xl border border-rose-400/20 bg-rose-500/5 p-4 text-sm text-rose-200'>
            <p>{error}</p>
            <Button
              type='button'
              size='sm'
              variant='secondary'
              onClick={() => void loadReviews()}
            >
              Try again
            </Button>
          </div>
        ) : reviews.length === 0 ? (
          <p className='rounded-2xl border border-dashed border-white/10 bg-white/5 p-4 text-sm text-slate-300'>
            No reviews yet. Be the first to share a rating.
          </p>
        ) : (
          <div className='space-y-3'>
            {reviews.map((review) => (
              <div
                key={review.id}
                className='rounded-2xl border border-white/10 bg-white/5 p-4'
              >
                <div className='flex flex-wrap items-start justify-between gap-3'>
                  <div>
                    <p className='font-semibold text-white'>
                      {review.authorName}
                      {review.isMine ? (
                        <span className='ml-2 text-xs font-normal text-cyan-200'>
                          You
                        </span>
                      ) : null}
                    </p>
                    <p className='text-xs text-slate-400'>
                      {formatReviewDate(review.createdAt)}
                    </p>
                  </div>
                  <Badge variant='accent'>
                    <Star className='mr-1 h-3.5 w-3.5 fill-current' />
                    {review.rating} / 10
                  </Badge>
                </div>
                {review.body ? (
                  <p className='mt-3 whitespace-pre-line text-sm leading-6 text-slate-200'>
                    {review.body}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
