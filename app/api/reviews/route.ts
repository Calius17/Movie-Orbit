import { NextRequest, NextResponse } from 'next/server';

import { getApiDisplayName, getApiSession, isStaffProfile } from '@/lib/api-auth';
import {
  isReviewRating,
  normalizeReviewBody,
  REVIEW_BODY_MAX,
  REVIEW_TITLE_MAX,
  toReviewDto,
} from '@/lib/reviews';

export const dynamic = 'force-dynamic';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

async function readPayload(request: NextRequest) {
  try {
    return (await request.json()) as Record<string, unknown>;
  } catch {
    return {} as Record<string, unknown>;
  }
}

export async function GET(request: NextRequest) {
  const { supabase, user, profile } = await getApiSession();
  const scope = request.nextUrl.searchParams.get('scope');

  if (scope === 'recent') {
    if (!user) {
      return NextResponse.json(
        { error: 'Not authenticated.' },
        { status: 401 },
      );
    }

    if (!isStaffProfile(profile)) {
      return NextResponse.json({ error: 'Staff access required.' }, { status: 403 });
    }

    const requestedLimit = Number(
      request.nextUrl.searchParams.get('limit') ?? '50',
    );
    const limit =
      Number.isInteger(requestedLimit) && requestedLimit > 0
        ? Math.min(requestedLimit, 100)
        : 50;

    const { data, error } = await supabase
      .from('reviews')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      return NextResponse.json(
        { error: 'Could not load reviews.' },
        { status: 500 },
      );
    }

    return NextResponse.json({
      reviews: (data ?? []).map((row) => toReviewDto(row, user.id)),
    });
  }

  const tmdbId = Number(request.nextUrl.searchParams.get('tmdb_id'));
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return NextResponse.json(
      { error: 'A valid TMDB movie id is required.' },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from('reviews')
    .select('*')
    .eq('tmdb_id', tmdbId)
    .eq('is_hidden', false)
    .order('created_at', { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: 'Could not load reviews.' },
      { status: 500 },
    );
  }

  const reviews = (data ?? []).map((row) =>
    toReviewDto(row, user?.id ?? null),
  );
  const total = reviews.reduce((sum, review) => sum + review.rating, 0);
  const mine = user
    ? (reviews.find((review) => review.isMine) ?? null)
    : null;

  return NextResponse.json({
    reviews,
    mine,
    count: reviews.length,
    average: reviews.length
      ? Number((total / reviews.length).toFixed(2))
      : null,
  });
}

export async function POST(request: NextRequest) {
  const { supabase, user, profile } = await getApiSession();

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const payload = await readPayload(request);
  const tmdbId = payload.tmdbId;
  if (
    typeof tmdbId !== 'number' ||
    !Number.isInteger(tmdbId) ||
    tmdbId <= 0
  ) {
    return NextResponse.json(
      { error: 'A valid TMDB movie id is required.' },
      { status: 400 },
    );
  }

  if (!isReviewRating(payload.rating)) {
    return NextResponse.json(
      { error: 'Rating must be a whole number from 1 to 10.' },
      { status: 400 },
    );
  }

  const body = normalizeReviewBody(payload.body);
  if (body === undefined) {
    return NextResponse.json(
      { error: 'Review text must be a string.' },
      { status: 400 },
    );
  }

  if (body && body.length > REVIEW_BODY_MAX) {
    return NextResponse.json(
      { error: `Review text must be ${REVIEW_BODY_MAX} characters or fewer.` },
      { status: 400 },
    );
  }

  let title =
    typeof payload.title === 'string'
      ? payload.title.trim().slice(0, REVIEW_TITLE_MAX)
      : '';

  if (!title) {
    const { data: watchlistItem } = await supabase
      .from('watchlist_items')
      .select('title')
      .eq('user_id', user.id)
      .eq('tmdb_id', tmdbId)
      .maybeSingle();

    title = watchlistItem?.title?.trim() ?? '';
  }

  const { data, error } = await supabase
    .from('reviews')
    .upsert(
      {
        user_id: user.id,
        author_name: getApiDisplayName(user, profile),
        tmdb_id: tmdbId,
        title: title || null,
        rating: payload.rating,
        body,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,tmdb_id' },
    )
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: 'Could not save your review.' },
      { status: 500 },
    );
  }

  return NextResponse.json({
    review: toReviewDto(data, user.id),
  });
}

export async function PATCH(request: NextRequest) {
  const { supabase, user, profile } = await getApiSession();

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  if (!isStaffProfile(profile)) {
    return NextResponse.json({ error: 'Staff access required.' }, { status: 403 });
  }

  const payload = await readPayload(request);
  if (!isUuid(payload.id) || typeof payload.isHidden !== 'boolean') {
    return NextResponse.json(
      { error: 'A valid review id and visibility value are required.' },
      { status: 400 },
    );
  }

  const { data, error } = await supabase
    .from('reviews')
    .update({ is_hidden: payload.isHidden, updated_at: new Date().toISOString() })
    .eq('id', payload.id)
    .select('*')
    .single();

  if (error) {
    return NextResponse.json(
      {
        error:
          error.code === 'PGRST116'
            ? 'Review not found.'
            : 'Could not update this review.',
      },
      { status: error.code === 'PGRST116' ? 404 : 500 },
    );
  }

  if (!data) {
    return NextResponse.json(
      { error: 'Review not found.' },
      { status: 404 },
    );
  }

  return NextResponse.json({ review: toReviewDto(data, user.id) });
}

export async function DELETE(request: NextRequest) {
  const { supabase, user, profile } = await getApiSession();

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const id = request.nextUrl.searchParams.get('id');
  if (!isUuid(id)) {
    return NextResponse.json(
      { error: 'A valid review id is required.' },
      { status: 400 },
    );
  }

  const { data: review, error: readError } = await supabase
    .from('reviews')
    .select('id, user_id')
    .eq('id', id)
    .maybeSingle();

  if (readError) {
    return NextResponse.json(
      { error: 'Could not load this review.' },
      { status: 500 },
    );
  }

  if (!review) {
    return NextResponse.json({ error: 'Review not found.' }, { status: 404 });
  }

  if (review.user_id !== user.id && !isStaffProfile(profile)) {
    return NextResponse.json(
      { error: 'You can only delete your own review.' },
      { status: 403 },
    );
  }

  const { error } = await supabase.from('reviews').delete().eq('id', id);
  if (error) {
    return NextResponse.json(
      { error: 'Could not delete this review.' },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true });
}
