import type { Json } from '@/lib/types';

export const WATCH_STATUSES = ['plan', 'watching', 'watched'] as const;

export type WatchStatus = (typeof WATCH_STATUSES)[number];

export const WATCH_STATUS_LABELS: Record<WatchStatus, string> = {
  plan: 'Plan to watch',
  watching: 'Watching',
  watched: 'Watched',
};

export const MAX_WATCHLIST_NOTES = 2000;

export type WatchlistGenre = {
  id: number;
  name: string;
};

export type WatchlistItemDto = {
  id: string;
  tmdbId: number;
  title: string;
  posterPath: string | null;
  genres: WatchlistGenre[];
  runtimeMinutes: number | null;
  status: WatchStatus;
  notes: string;
  watchedAt: string | null;
  addedAt: string;
  updatedAt: string;
  myRating: number | null;
};

export type WatchlistItem = Omit<WatchlistItemDto, 'id' | 'tmdbId'> & {
  /** TMDB id, kept as `id` so existing movie links keep working. */
  id: number;
};

type WatchlistRowLike = {
  id: string;
  tmdb_id: number;
  title: string;
  poster_path: string | null;
  genres: Json;
  runtime_minutes: number | null;
  status: string;
  notes: string | null;
  watched_at: string | null;
  added_at: string;
  updated_at: string;
};

export function isWatchStatus(value: unknown): value is WatchStatus {
  return (
    typeof value === 'string' &&
    (WATCH_STATUSES as readonly string[]).includes(value)
  );
}

export function isTmdbId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

export function toWatchlistGenres(value: Json): WatchlistGenre[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((genre) => {
    if (
      genre &&
      typeof genre === 'object' &&
      !Array.isArray(genre) &&
      typeof genre.id === 'number' &&
      typeof genre.name === 'string'
    ) {
      return [{ id: genre.id, name: genre.name }];
    }

    return [];
  });
}

export function toWatchlistDto(
  row: WatchlistRowLike,
  myRating: number | null,
): WatchlistItemDto {
  return {
    id: row.id,
    tmdbId: row.tmdb_id,
    title: row.title,
    posterPath: row.poster_path,
    genres: toWatchlistGenres(row.genres),
    runtimeMinutes: row.runtime_minutes,
    status: isWatchStatus(row.status) ? row.status : 'plan',
    notes: row.notes ?? '',
    watchedAt: row.watched_at,
    addedAt: row.added_at,
    updatedAt: row.updated_at,
    myRating,
  };
}

export function toWatchlistItem(dto: WatchlistItemDto): WatchlistItem {
  return {
    id: dto.tmdbId,
    title: dto.title,
    posterPath: dto.posterPath,
    genres: dto.genres,
    runtimeMinutes: dto.runtimeMinutes,
    status: dto.status,
    notes: dto.notes,
    watchedAt: dto.watchedAt,
    addedAt: dto.addedAt,
    updatedAt: dto.updatedAt,
    myRating: dto.myRating,
  };
}
