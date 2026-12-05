import { NextResponse } from 'next/server';

import { getApiSession } from '@/lib/api-auth';
import {
  buildGenreNameMap,
  buildGenreProfile,
  explainReason,
  pickTopGenres,
  scoreCandidate,
  type RecommendationItem,
  type RecommendationResult,
  type RecommendationReview,
} from '@/lib/recommendations';
import { getTmdbMovieDetails, type TmdbMovie } from '@/lib/tmdb-server';
import { isWatchStatus, toWatchlistGenres } from '@/lib/watchlist';

export const dynamic = 'force-dynamic';

const RECOMMENDATION_LIMIT = 12;
const DISCOVER_MIN_VOTES = 200;
const FAVOURITE_SEED_LIMIT = 3;
const MAX_REVIEW_GENRE_LOOKUPS = 10;

type TmdbListPayload = {
  results?: TmdbMovie[];
};

type Seed = {
  tmdbId: number;
  title: string;
  rating: number;
};

type CandidateMeta = {
  movie: TmdbMovie;
  fromFavouriteSimilar: boolean;
  seed: Seed | null;
};

function getTmdbCredentials() {
  const apiKey =
    process.env.TMDB_API_KEY ?? process.env.NEXT_PUBLIC_TMDB_API_KEY;
  const bearerToken =
    process.env.TMDB_BEARER_TOKEN ?? process.env.TMDB_API_READ_ACCESS_TOKEN;

  return { apiKey, bearerToken };
}

async function fetchTmdbList(
  path: string,
  searchParams: Record<string, string> = {},
): Promise<TmdbMovie[]> {
  const { apiKey, bearerToken } = getTmdbCredentials();

  if (!apiKey && !bearerToken) {
    throw new Error('TMDB credentials are missing.');
  }

  const url = new URL(`https://api.themoviedb.org/3/${path}`);
  if (apiKey) {
    url.searchParams.set('api_key', apiKey);
  }

  Object.entries(searchParams).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  const response = await fetch(url.toString(), {
    headers: {
      Accept: 'application/json',
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
    },
    next: { revalidate: 300 },
  });

  if (!response.ok) {
    const tmdbError = (await response.json().catch(() => null)) as {
      status_message?: string;
    } | null;
    throw new Error(
      tmdbError?.status_message ?? `TMDB request failed (${response.status}).`,
    );
  }

  const payload = (await response.json()) as TmdbListPayload;
  return (payload.results ?? []).filter(
    (movie) =>
      movie &&
      typeof movie.id === 'number' &&
      typeof movie.title === 'string' &&
      Boolean(movie.title),
  );
}

function toRecommendationResult(
  movie: TmdbMovie,
  reason: string,
): RecommendationResult {
  return {
    id: movie.id,
    title: movie.title,
    releaseDate: movie.release_date ?? '',
    rating:
      typeof movie.vote_average === 'number' ? movie.vote_average : 0,
    posterPath: movie.poster_path ?? null,
    overview: movie.overview ?? '',
    reason,
  };
}

async function loadTrending(): Promise<RecommendationResult[]> {
  let movies = await fetchTmdbList('trending/movie/week', {
    language: 'en-US',
  });

  if (movies.length === 0) {
    movies = await fetchTmdbList('movie/popular', {
      language: 'en-US',
      page: '1',
    });
  }

  return movies
    .slice(0, RECOMMENDATION_LIMIT)
    .map((movie) => toRecommendationResult(movie, 'Trending now'));
}

export async function GET() {
  const { supabase, user } = await getApiSession();

  if (!user) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 });
  }

  const { data: watchlistRows, error: watchlistError } = await supabase
    .from('watchlist_items')
    .select('tmdb_id, title, genres, status')
    .eq('user_id', user.id);

  if (watchlistError) {
    return NextResponse.json(
      { error: 'Could not load your watchlist.' },
      { status: 500 },
    );
  }

  const { data: reviewRows, error: reviewsError } = await supabase
    .from('reviews')
    .select('tmdb_id, title, rating')
    .eq('user_id', user.id)
    .order('rating', { ascending: false });

  if (reviewsError) {
    return NextResponse.json(
      { error: 'Could not load your ratings.' },
      { status: 500 },
    );
  }

  const items: RecommendationItem[] = (watchlistRows ?? []).map((row) => ({
    tmdbId: row.tmdb_id,
    title: row.title,
    genres: toWatchlistGenres(row.genres),
    status: isWatchStatus(row.status) ? row.status : 'plan',
  }));

  const reviews: RecommendationReview[] = (reviewRows ?? []).map((row) => ({
    tmdbId: row.tmdb_id,
    title: row.title,
    rating: row.rating,
  }));

  const { apiKey, bearerToken } = getTmdbCredentials();
  if (!apiKey && !bearerToken) {
    return NextResponse.json(
      { error: 'TMDB credentials are missing.' },
      { status: 500 },
    );
  }

  // Cold start: no watchlist and no ratings yet, so show trending titles and
  // explain how to unlock personalised picks.
  if (items.length === 0 && reviews.length === 0) {
    try {
      const recommendations = await loadTrending();

      return NextResponse.json({
        recommendations,
        coldStart: true,
        hint: 'Rate a few movies or add them to your watchlist to unlock personalised picks.',
      });
    } catch {
      return NextResponse.json(
        { error: 'Could not load trending movies from TMDB.' },
        { status: 502 },
      );
    }
  }

  // Reviews can exist for movies that were never added to the watchlist. The
  // reviews table does not store genres, so resolve genres from TMDB for a
  // bounded number of those titles before building the taste profile.
  const watchlistIds = new Set(items.map((item) => item.tmdbId));
  const reviewsNeedingGenres = reviews
    .filter(
      (review) =>
        !watchlistIds.has(review.tmdbId) &&
        Number.isInteger(review.tmdbId) &&
        review.tmdbId > 0,
    )
    .slice(0, MAX_REVIEW_GENRE_LOOKUPS);

  const reviewGenres = new Map<number, { id: number; name: string }[]>();
  const titleById = new Map(
    items.map((item) => [item.tmdbId, item.title] as const),
  );

  if (reviewsNeedingGenres.length > 0) {
    const details = await Promise.allSettled(
      reviewsNeedingGenres.map((review) =>
        getTmdbMovieDetails(review.tmdbId),
      ),
    );

    details.forEach((result, index) => {
      if (result.status !== 'fulfilled') {
        return;
      }

      const review = reviewsNeedingGenres[index];
      reviewGenres.set(review.tmdbId, result.value.genres);
      if (result.value.title) {
        titleById.set(review.tmdbId, result.value.title);
      }
    });
  }

  const enrichedReviews: RecommendationReview[] = reviews.map((review) => ({
    ...review,
    genres: reviewGenres.get(review.tmdbId),
  }));

  const profile = buildGenreProfile(items, enrichedReviews);
  const genreNames = buildGenreNameMap([
    ...items,
    ...enrichedReviews.map((review) => ({
      genres: review.genres ?? [],
    })),
  ]);
  const topGenreIds = pickTopGenres(profile, 3);

  // Use the user's highest-rated movies as "more like this" seeds. Ratings
  // below 6 are excluded so we do not recommend movies similar to something
  // the user disliked.
  const seeds: Seed[] = [...enrichedReviews]
    .filter(
      (review) =>
        Number.isInteger(review.tmdbId) &&
        review.tmdbId > 0 &&
        review.rating >= 6,
    )
    .sort(
      (left, right) =>
        right.rating - left.rating || left.tmdbId - right.tmdbId,
    )
    .slice(0, FAVOURITE_SEED_LIMIT)
    .map((review) => ({
      tmdbId: review.tmdbId,
      title: (review.title?.trim() || titleById.get(review.tmdbId) || '').trim(),
      rating: review.rating,
    }));

  const discoverRequests = topGenreIds.map((genreId) =>
    fetchTmdbList('discover/movie', {
      with_genres: String(genreId),
      sort_by: 'popularity.desc',
      'vote_count.gte': String(DISCOVER_MIN_VOTES),
      include_adult: 'false',
      language: 'en-US',
      page: '1',
    }),
  );

  const similarRequests = seeds.map((seed) =>
    fetchTmdbList(`movie/${seed.tmdbId}/recommendations`, {
      language: 'en-US',
      page: '1',
    }),
  );

  const excludedIds = new Set<number>([
    ...items.map((item) => item.tmdbId),
    ...reviews.map((review) => review.tmdbId),
    ...seeds.map((seed) => seed.tmdbId),
  ]);

  const candidates = new Map<number, CandidateMeta>();
  let hadError = false;

  const settled = await Promise.allSettled([
    ...discoverRequests,
    ...similarRequests,
  ]);

  settled.forEach((result, index) => {
    if (result.status === 'rejected') {
      hadError = true;
      return;
    }

    const isSimilar = index >= discoverRequests.length;
    const seed = isSimilar
      ? (seeds[index - discoverRequests.length] ?? null)
      : null;

    result.value.forEach((movie) => {
      if (excludedIds.has(movie.id)) {
        return;
      }

      const existing = candidates.get(movie.id);
      if (!existing) {
        candidates.set(movie.id, {
          movie,
          fromFavouriteSimilar: isSimilar,
          seed,
        });
        return;
      }

      // A movie can appear in both a genre discover list and a favourite's
      // similar list. Prefer the stronger similar-list signal.
      if (isSimilar && !existing.fromFavouriteSimilar) {
        existing.fromFavouriteSimilar = true;
        existing.seed = seed;
      } else if (isSimilar && !existing.seed) {
        existing.seed = seed;
      }
    });
  });

  if (hadError && candidates.size === 0) {
    return NextResponse.json(
      { error: 'Could not load recommendations from TMDB.' },
      { status: 502 },
    );
  }

  const recommendations = [...candidates.values()]
    .map(({ movie, fromFavouriteSimilar, seed }) => {
      const score = scoreCandidate(movie, profile, fromFavouriteSimilar);
      const reason = explainReason(movie, profile, {
        genreNames,
        seed,
        fromFavouriteSimilar,
        fallback: fromFavouriteSimilar
          ? 'Because it is similar to a movie you rated highly'
          : 'Popular with movie fans',
      });

      return { movie, score, reason };
    })
    .sort(
      (left, right) =>
        right.score - left.score ||
        (right.movie.vote_average ?? 0) - (left.movie.vote_average ?? 0) ||
        (right.movie.vote_count ?? 0) - (left.movie.vote_count ?? 0) ||
        left.movie.id - right.movie.id,
    )
    .slice(0, RECOMMENDATION_LIMIT)
    .map(({ movie, reason }) => toRecommendationResult(movie, reason));

  return NextResponse.json({
    recommendations,
    coldStart: false,
    hint: null,
  });
}
