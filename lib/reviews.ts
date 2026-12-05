export const REVIEW_RATING_MIN = 1;
export const REVIEW_RATING_MAX = 10;
export const REVIEW_BODY_MAX = 2000;
export const REVIEW_TITLE_MAX = 300;

export type ReviewDto = {
  id: string;
  tmdbId: number;
  authorName: string;
  title: string;
  rating: number;
  body: string;
  isHidden: boolean;
  isMine: boolean;
  createdAt: string;
  updatedAt: string;
};

type ReviewRowLike = {
  id: string;
  user_id: string;
  author_name: string | null;
  tmdb_id: number;
  title: string | null;
  rating: number;
  body: string | null;
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
};

export function isReviewRating(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= REVIEW_RATING_MIN &&
    value <= REVIEW_RATING_MAX
  );
}

export function normalizeReviewBody(value: unknown): string | null | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function toReviewDto(
  row: ReviewRowLike,
  currentUserId: string | null,
): ReviewDto {
  return {
    id: row.id,
    tmdbId: row.tmdb_id,
    authorName: row.author_name?.trim() || 'Movie fan',
    title: row.title ?? '',
    rating: row.rating,
    body: row.body ?? '',
    isHidden: row.is_hidden,
    isMine: Boolean(currentUserId && row.user_id === currentUserId),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
