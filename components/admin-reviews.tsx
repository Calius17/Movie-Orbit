'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, Star, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { ReviewDto } from '@/lib/reviews';

function formatReviewDate(value: string) {
  if (!value) {
    return '';
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function AdminReviewsPanel({
  limit = 50,
}: {
  limit?: number;
}) {
  const [reviews, setReviews] = useState<ReviewDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/reviews?scope=recent&limit=${limit}`, {
        cache: 'no-store',
      });
      const payload = (await response.json()) as {
        reviews?: ReviewDto[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error ?? 'Could not load reviews.');
      }

      setReviews(payload.reviews ?? []);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : 'Could not load reviews.',
      );
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  async function toggleHidden(review: ReviewDto) {
    setBusyId(review.id);
    setError(null);

    try {
      const response = await fetch('/api/reviews', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: review.id, isHidden: !review.isHidden }),
      });
      const payload = (await response.json()) as {
        review?: ReviewDto;
        error?: string;
      };
      const updated = payload.review;

      if (!response.ok || !updated) {
        throw new Error(payload.error ?? 'Could not update this review.');
      }

      setReviews((current) =>
        current.map((item) => (item.id === review.id ? updated : item)),
      );
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : 'Could not update this review.',
      );
    } finally {
      setBusyId(null);
    }
  }

  async function deleteReview(review: ReviewDto) {
    setBusyId(review.id);
    setError(null);

    try {
      const response = await fetch(`/api/reviews?id=${review.id}`, {
        method: 'DELETE',
      });
      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? 'Could not delete this review.');
      }

      setReviews((current) =>
        current.filter((item) => item.id !== review.id),
      );
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : 'Could not delete this review.',
      );
    } finally {
      setBusyId(null);
    }
  }

  const hiddenCount = reviews.filter((review) => review.isHidden).length;

  return (
    <Card className='border-white/10 bg-slate-950/85 text-white'>
      <CardContent className='space-y-4 p-5'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div>
            <h2 className='text-lg font-semibold'>Recent reviews</h2>
            <p className='text-xs text-slate-400'>
              Hide reviews from public pages or remove them permanently.
            </p>
          </div>
          <div className='flex items-center gap-2'>
            <Badge variant='secondary'>{reviews.length} recent</Badge>
            <Badge variant={hiddenCount > 0 ? 'warning' : 'success'}>
              {hiddenCount} hidden
            </Badge>
          </div>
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
            No reviews have been published yet.
          </p>
        ) : (
          <div className='space-y-3'>
            {reviews.map((review) => (
              <div
                key={review.id}
                className='rounded-3xl border border-white/10 bg-white/5 p-4'
              >
                <div className='flex flex-wrap items-start justify-between gap-3'>
                  <div>
                    <p className='font-semibold text-white'>
                      {review.authorName}
                    </p>
                    <p className='text-xs text-slate-400'>
                      {review.title ? (
                        <Link
                          href={`/movie/${review.tmdbId}`}
                          className='text-cyan-200 hover:underline'
                        >
                          {review.title}
                        </Link>
                      ) : (
                        `TMDB #${review.tmdbId}`
                      )}{' '}
                      · {formatReviewDate(review.createdAt)}
                    </p>
                  </div>
                  <div className='flex items-center gap-2'>
                    <Badge variant='accent'>
                      <Star className='mr-1 h-3.5 w-3.5 fill-current' />
                      {review.rating} / 10
                    </Badge>
                    <Badge variant={review.isHidden ? 'warning' : 'success'}>
                      {review.isHidden ? 'Hidden' : 'Visible'}
                    </Badge>
                  </div>
                </div>

                {review.body ? (
                  <p className='mt-3 whitespace-pre-line text-sm leading-6 text-slate-200'>
                    {review.body}
                  </p>
                ) : (
                  <p className='mt-3 text-sm italic text-slate-400'>
                    Rating only, no review text.
                  </p>
                )}

                <div className='mt-3 flex flex-wrap gap-2'>
                  <Button
                    type='button'
                    size='sm'
                    variant='secondary'
                    disabled={busyId === review.id}
                    onClick={() => void toggleHidden(review)}
                  >
                    {review.isHidden ? (
                      <Eye className='h-4 w-4' />
                    ) : (
                      <EyeOff className='h-4 w-4' />
                    )}
                    {busyId === review.id
                      ? 'Saving...'
                      : review.isHidden
                        ? 'Unhide'
                        : 'Hide'}
                  </Button>
                  <Button
                    type='button'
                    size='sm'
                    variant='outline'
                    disabled={busyId === review.id}
                    onClick={() => void deleteReview(review)}
                  >
                    <Trash2 className='h-4 w-4' />
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
