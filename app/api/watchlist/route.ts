import { NextRequest, NextResponse } from 'next/server';

import { getApiSession } from '@/lib/api-auth';
import { getTmdbMovieDetails } from '@/lib/tmdb-server';
import {
  isTmdbId,
  isWatchStatus,
  MAX_WATCHLIST_NOTES,
  toWatchlistDto,
} from '@/lib/watchlist';

export const dynamic = 'force-dynamic';

type WatchlistPayload = {
  tmdbId?: unknown;
  status?: unknown;
  notes?: unknown;
};

async function readPayload(request: NextRequest): Promise<WatchlistPayload> {
  try {
    return (await request.json()) as WatchlistPayload;
  } catch {
    return {};
  }
}

async function getMyRating(
  supabase: Awaited<ReturnType<typeof getApiSession>>['supabase'],
  userId: string,
  tmdbId: number,
) {
  const { data } = await supabase
    .from('reviews')
    .select('rating')
    .eq('user_id', userId)
    .eq('tmdb_id', tmdbId)
    .maybeSingle();

  return data?.rating ?? null;
}

export async function GET() {
  const { supabase, user } = await getApiSession();

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const { data: rows, error } = await supabase
    .from('watchlist_items')
    .select('*')
    .eq('user_id', user.id)
    .order('added_at', { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: 'Could not load your watchlist.' },
      { status: 500 },
    );
  }

  const tmdbIds = (rows ?? []).map((row) => row.tmdb_id);
  const ratings = new Map<number, number>();

  if (tmdbIds.length > 0) {
    const { data: reviews } = await supabase
      .from('reviews')
      .select('tmdb_id, rating')
      .eq('user_id', user.id)
      .in('tmdb_id', tmdbIds);

    (reviews ?? []).forEach((review) => {
      ratings.set(review.tmdb_id, review.rating);
    });
  }

  return NextResponse.json({
    items: (rows ?? []).map((row) =>
      toWatchlistDto(row, ratings.get(row.tmdb_id) ?? null),
    ),
  });
}

export async function POST(request: NextRequest) {
  const { supabase, user } = await getApiSession();

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const payload = await readPayload(request);
  if (!isTmdbId(payload.tmdbId)) {
    return NextResponse.json(
      { error: 'A valid TMDB movie id is required.' },
      { status: 400 },
    );
  }

  const { data: existing, error: existingError } = await supabase
    .from('watchlist_items')
    .select('id')
    .eq('user_id', user.id)
    .eq('tmdb_id', payload.tmdbId)
    .maybeSingle();

  if (existingError) {
    return NextResponse.json(
      { error: 'Could not check your watchlist.' },
      { status: 500 },
    );
  }

  if (existing) {
    return NextResponse.json(
      { error: 'This movie is already in your watchlist.' },
      { status: 409 },
    );
  }

  let movie;
  try {
    movie = await getTmdbMovieDetails(payload.tmdbId);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Could not load movie details from TMDB.',
      },
      { status: 502 },
    );
  }

  const { data: inserted, error } = await supabase
    .from('watchlist_items')
    .insert({
      user_id: user.id,
      tmdb_id: movie.id,
      title: movie.title,
      poster_path: movie.poster_path,
      genres: movie.genres.map((genre) => ({
        id: genre.id,
        name: genre.name,
      })),
      runtime_minutes: movie.runtime || null,
      status: 'plan',
    })
    .select('*')
    .single();

  if (error || !inserted) {
    if (error?.code === '23505') {
      return NextResponse.json(
        { error: 'This movie is already in your watchlist.' },
        { status: 409 },
      );
    }

    return NextResponse.json(
      { error: 'Could not add this movie to your watchlist.' },
      { status: 500 },
    );
  }

  return NextResponse.json(
    { item: toWatchlistDto(inserted, null) },
    { status: 201 },
  );
}

export async function PATCH(request: NextRequest) {
  const { supabase, user } = await getApiSession();

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const payload = await readPayload(request);
  if (!isTmdbId(payload.tmdbId)) {
    return NextResponse.json(
      { error: 'A valid TMDB movie id is required.' },
      { status: 400 },
    );
  }

  const hasStatus = payload.status !== undefined;
  const hasNotes = payload.notes !== undefined;

  if (!hasStatus && !hasNotes) {
    return NextResponse.json(
      { error: 'Provide a status or notes to update.' },
      { status: 400 },
    );
  }

  if (hasStatus && !isWatchStatus(payload.status)) {
    return NextResponse.json(
      { error: 'Status must be plan, watching or watched.' },
      { status: 400 },
    );
  }

  if (
    hasNotes &&
    (typeof payload.notes !== 'string' ||
      payload.notes.length > MAX_WATCHLIST_NOTES)
  ) {
    return NextResponse.json(
      { error: `Notes must be text up to ${MAX_WATCHLIST_NOTES} characters.` },
      { status: 400 },
    );
  }

  const { data: existing, error: existingError } = await supabase
    .from('watchlist_items')
    .select('*')
    .eq('user_id', user.id)
    .eq('tmdb_id', payload.tmdbId)
    .maybeSingle();

  if (existingError) {
    return NextResponse.json(
      { error: 'Could not load this watchlist item.' },
      { status: 500 },
    );
  }

  if (!existing) {
    return NextResponse.json(
      { error: 'Watchlist item not found.' },
      { status: 404 },
    );
  }

  const update: {
    updated_at: string;
    status?: 'plan' | 'watching' | 'watched';
    notes?: string | null;
    watched_at?: string | null;
  } = {
    updated_at: new Date().toISOString(),
  };

  if (hasStatus) {
    const status = payload.status as 'plan' | 'watching' | 'watched';
    update.status = status;
    update.watched_at =
      status === 'watched' ? (existing.watched_at ?? new Date().toISOString()) : null;
  }

  if (hasNotes) {
    const notes = (payload.notes as string).trim();
    update.notes = notes ? notes : null;
  }

  const { data: updated, error } = await supabase
    .from('watchlist_items')
    .update(update)
    .eq('id', existing.id)
    .select('*')
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: 'Could not update this watchlist item.' },
      { status: 500 },
    );
  }

  return NextResponse.json({
    item: toWatchlistDto(updated, await getMyRating(supabase, user.id, updated.tmdb_id)),
  });
}

export async function DELETE(request: NextRequest) {
  const { supabase, user } = await getApiSession();

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const tmdbId = Number(request.nextUrl.searchParams.get('tmdb_id'));
  if (!isTmdbId(tmdbId)) {
    return NextResponse.json(
      { error: 'A valid TMDB movie id is required.' },
      { status: 400 },
    );
  }

  const { data: removed, error } = await supabase
    .from('watchlist_items')
    .delete()
    .eq('user_id', user.id)
    .eq('tmdb_id', tmdbId)
    .select('id');

  if (error) {
    return NextResponse.json(
      { error: 'Could not remove this watchlist item.' },
      { status: 500 },
    );
  }

  if (!removed || removed.length === 0) {
    return NextResponse.json(
      { error: 'Watchlist item not found.' },
      { status: 404 },
    );
  }

  return NextResponse.json({ ok: true });
}
