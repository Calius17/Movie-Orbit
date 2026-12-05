import type { WatchStatus } from '@/lib/watchlist';

/**
 * Pure, network-free recommendation helpers.
 *
 * Keeping this module free of Supabase and TMDB calls makes the scoring rules
 * easy to reason about and unit test. The API route is responsible for loading
 * the user's data and fetching candidates from TMDB.
 */

export type RecommendationGenre = {
  id: number;
  name: string;
};

export type RecommendationItem = {
  tmdbId: number;
  title: string;
  genres: RecommendationGenre[];
  status: WatchStatus;
};

export type RecommendationReview = {
  tmdbId: number;
  title?: string | null;
  rating: number;
  /** Genres resolved from TMDB when the reviewed movie is not in the watchlist. */
  genres?: RecommendationGenre[];
};

export type GenreProfile = Record<number, number>;

/**
 * A user with no watchlist items and no reviews has no signal to personalise
 * from, so the API shows trending titles instead.
 */
export function isColdStart(
  items: readonly RecommendationItem[],
  reviews: readonly RecommendationReview[],
): boolean {
  return items.length === 0 && reviews.length === 0;
}

/** Every TMDB id the user already tracks or has reviewed. */
export function collectOwnedTmdbIds(
  items: readonly RecommendationItem[],
  reviews: readonly RecommendationReview[],
): Set<number> {
  const owned = new Set<number>();

  items.forEach((item) => {
    if (Number.isFinite(item.tmdbId)) {
      owned.add(item.tmdbId);
    }
  });

  reviews.forEach((review) => {
    if (Number.isFinite(review.tmdbId)) {
      owned.add(review.tmdbId);
    }
  });

  return owned;
}

/** Drops candidates the user already owns so picks are always new titles. */
export function excludeOwnedCandidates<T extends { id?: number }>(
  candidates: readonly T[],
  ownedIds: ReadonlySet<number>,
): T[] {
  return candidates.filter(
    (candidate) =>
      typeof candidate.id !== 'number' || !ownedIds.has(candidate.id),
  );
}

export type RecommendationCandidate = {
  id?: number;
  title?: string;
  genre_ids?: number[];
  genres?: { id: number }[];
  vote_average?: number;
  vote_count?: number;
};

export type RecommendationResult = {
  id: number;
  title: string;
  releaseDate: string;
  rating: number;
  posterPath: string | null;
  overview: string;
  reason: string;
};

export type RecommendationsResponse = {
  recommendations: RecommendationResult[];
  coldStart: boolean;
  hint: string | null;
};

export type ReasonSeed = {
  title: string;
  rating: number;
};

export type ExplainReasonContext = {
  genreNames?: Record<number, string>;
  seed?: ReasonSeed | null;
  fromFavouriteSimilar?: boolean;
  fallback?: string;
};

const STATUS_GENRE_WEIGHTS: Record<WatchStatus, number> = {
  watched: 1,
  watching: 0.6,
  plan: 0.2,
};

function reviewGenreWeight(rating: number) {
  if (!Number.isFinite(rating)) {
    return 0;
  }

  if (rating >= 8) {
    return 1.5;
  }

  if (rating >= 6) {
    return 0.5;
  }

  if (rating <= 4) {
    return -1;
  }

  return 0;
}

function addGenreWeight(
  profile: GenreProfile,
  genres: readonly RecommendationGenre[],
  weight: number,
) {
  if (!weight) {
    return;
  }

  genres.forEach((genre) => {
    if (!Number.isFinite(genre.id)) {
      return;
    }

    profile[genre.id] = (profile[genre.id] ?? 0) + weight;
  });
}

/**
 * Builds a genre taste profile from watchlist statuses and the user's reviews.
 *
 * Status contributes a base weight per genre:
 * - watched: +1.0
 * - watching: +0.6
 * - plan: +0.2
 *
 * Reviews adjust the genres of the matching watchlist title:
 * - rating >= 8: +1.5
 * - rating 6-7: +0.5
 * - rating <= 4: -1.0
 *
 * Reviews without a matching watchlist item cannot be mapped to genres here,
 * but they are still used by the API to seed TMDB "similar" lookups.
 */
export function buildGenreProfile(
  items: readonly RecommendationItem[],
  reviews: readonly RecommendationReview[],
): GenreProfile {
  const profile: GenreProfile = {};
  const itemsById = new Map(items.map((item) => [item.tmdbId, item]));

  items.forEach((item) => {
    const statusWeight = STATUS_GENRE_WEIGHTS[item.status] ?? 0;
    addGenreWeight(profile, item.genres, statusWeight);
  });

  reviews.forEach((review) => {
    const item = itemsById.get(review.tmdbId);
    const genres = item?.genres ?? review.genres ?? [];
    addGenreWeight(profile, genres, reviewGenreWeight(review.rating));
  });

  return profile;
}

/**
 * Returns the strongest positive genre ids in descending weight order.
 */
export function pickTopGenres(profile: GenreProfile, n: number): number[] {
  const limit = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  if (limit === 0) {
    return [];
  }

  return Object.entries(profile)
    .filter(([, weight]) => weight > 0)
    .sort(
      (left, right) =>
        right[1] - left[1] || Number(left[0]) - Number(right[0]),
    )
    .slice(0, limit)
    .map(([genreId]) => Number(genreId));
}

function candidateGenreIds(candidate: RecommendationCandidate): number[] {
  if (Array.isArray(candidate.genre_ids)) {
    return candidate.genre_ids.filter((genreId) => Number.isFinite(genreId));
  }

  if (Array.isArray(candidate.genres)) {
    return candidate.genres
      .map((genre) => genre.id)
      .filter((genreId) => Number.isFinite(genreId));
  }

  return [];
}

/**
 * Scores a candidate by its genre overlap with the taste profile, its TMDB
 * vote average and whether it came from a favourite movie's similar list.
 *
 * Genre weights are normalised by the total positive profile weight so a user
 * with dozens of tracked titles does not automatically outrank the vote and
 * similar-list signals.
 */
export function scoreCandidate(
  candidate: RecommendationCandidate,
  profile: GenreProfile,
  fromFavouriteSimilar: boolean,
): number {
  const positiveWeightTotal = Object.values(profile).reduce(
    (total, weight) => total + Math.max(0, weight),
    0,
  );

  const genreScore =
    positiveWeightTotal > 0
      ? candidateGenreIds(candidate).reduce(
          (total, genreId) =>
            total + (profile[genreId] ?? 0) / positiveWeightTotal,
          0,
        )
      : 0;

  const rawVoteAverage = candidate.vote_average;
  const voteAverage =
    typeof rawVoteAverage === 'number' && Number.isFinite(rawVoteAverage)
      ? Math.min(10, Math.max(0, rawVoteAverage))
      : 0;

  const ratingScore = 0.3 * (voteAverage / 10);
  const similarScore = fromFavouriteSimilar ? 0.4 : 0;

  return genreScore + ratingScore + similarScore;
}

/**
 * Collects genre id -> name pairs from watchlist items so reasons can use
 * human-readable genre names.
 */
export function buildGenreNameMap(
  items: readonly { genres: readonly RecommendationGenre[] }[],
): Record<number, string> {
  const names: Record<number, string> = {};

  items.forEach((item) => {
    item.genres.forEach((genre) => {
      const name = genre.name.trim();
      if (Number.isFinite(genre.id) && name) {
        names[genre.id] = name;
      }
    });
  });

  return names;
}

function joinGenreNames(names: string[]): string {
  if (names.length <= 1) {
    return names[0] ?? '';
  }

  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * Produces a short, human-readable explanation for a recommendation.
 *
 * Similar-list candidates prefer the seed review, e.g.
 * "Because you rated Inception 9/10". Discover candidates fall back to the
 * strongest overlapping genres, e.g. "Matches your taste for Drama and
 * Thriller".
 */
export function explainReason(
  candidate: RecommendationCandidate,
  profile: GenreProfile,
  context: ExplainReasonContext = {},
): string {
  const {
    genreNames = {},
    seed = null,
    fromFavouriteSimilar = false,
    fallback = 'Popular with movie fans',
  } = context;

  const seedTitle = seed?.title?.trim();
  if (fromFavouriteSimilar && seed && seedTitle) {
    return Number.isFinite(seed.rating) && seed.rating > 0
      ? `Because you rated ${seedTitle} ${seed.rating}/10`
      : `Because you liked ${seedTitle}`;
  }

  const candidateGenres = new Set(candidateGenreIds(candidate));
  const matchedNames = pickTopGenres(profile, 3)
    .filter((genreId) => candidateGenres.has(genreId))
    .map((genreId) => genreNames[genreId])
    .filter((name): name is string => Boolean(name))
    .slice(0, 2);

  if (matchedNames.length > 0) {
    return `Matches your taste for ${joinGenreNames(matchedNames)}`;
  }

  if (fromFavouriteSimilar) {
    return 'Because it is similar to a movie you rated highly';
  }

  return fallback;
}
