import type { WatchStatus, WatchlistGenre } from '@/lib/watchlist';

/**
 * Pure viewing-analytics helpers.
 *
 * The dashboard reads `watchlist_items` with status "watched" and passes those
 * rows in as plain objects. No Supabase, network or React code lives here so
 * the numbers stay easy to reason about and test.
 */

export type AnalyticsItem = {
  status: WatchStatus;
  runtimeMinutes: number | null;
  watchedAt: string | null;
  genres: readonly WatchlistGenre[];
};

export type GenreCount = {
  id: number;
  name: string;
  count: number;
};

export type MonthlyHoursPoint = {
  /** Stable sort key, e.g. "2025-07". */
  month: string;
  /** Short axis label, e.g. "Jul". */
  label: string;
  hours: number;
};

export type MonthlyActiveDaysPoint = {
  month: string;
  label: string;
  activeDays: number;
};

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const DEFAULT_MONTHS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

function watchedOnly(items: readonly AnalyticsItem[]): AnalyticsItem[] {
  return items.filter((item) => item.status === 'watched');
}

function validRuntime(value: number | null): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

function parseWatchedAt(value: string | null): Date | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(date: Date): string {
  return MONTH_LABELS[date.getMonth()];
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

/**
 * Turns a local calendar date into an integer day number so consecutive days
 * can be compared without daylight-saving-time surprises.
 */
function dayNumber(date: Date): number {
  return (
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS
  );
}

function normalizeMonthCount(months: number): number {
  if (!Number.isFinite(months)) {
    return DEFAULT_MONTHS;
  }

  return Math.max(0, Math.floor(months));
}

/**
 * Builds oldest-first, zero-filled month buckets ending with the current month.
 */
function buildMonthBuckets(months: number, now: Date) {
  const count = normalizeMonthCount(months);
  const buckets: {
    month: string;
    label: string;
    date: Date;
  }[] = [];

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    buckets.push({ month: monthKey(date), label: monthLabel(date), date });
  }

  return buckets;
}

/** Total runtime, in hours, of every title marked as watched. */
export function totalHours(items: readonly AnalyticsItem[]): number {
  const minutes = watchedOnly(items).reduce(
    (sum, item) => sum + validRuntime(item.runtimeMinutes),
    0,
  );

  return Math.round((minutes / 60) * 100) / 100;
}

/** Number of titles marked as watched. */
export function titlesWatched(items: readonly AnalyticsItem[]): number {
  return watchedOnly(items).length;
}

/** Top genres by number of watched titles, highest count first. */
export function genreBreakdown(
  items: readonly AnalyticsItem[],
  limit = 8,
): GenreCount[] {
  const max = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 8;
  const counts = new Map<number, GenreCount>();

  watchedOnly(items).forEach((item) => {
    const seen = new Set<number>();

    item.genres.forEach((genre) => {
      const name = genre.name.trim();
      if (!Number.isFinite(genre.id) || !name || seen.has(genre.id)) {
        return;
      }

      seen.add(genre.id);
      const existing = counts.get(genre.id);

      if (existing) {
        existing.count += 1;
      } else {
        counts.set(genre.id, { id: genre.id, name, count: 1 });
      }
    });
  });

  return [...counts.values()]
    .sort(
      (left, right) =>
        right.count - left.count ||
        left.name.localeCompare(right.name) ||
        left.id - right.id,
    )
    .slice(0, max);
}

/** Hours watched per month for the last `months` months, oldest first. */
export function monthlyHours(
  items: readonly AnalyticsItem[],
  months = DEFAULT_MONTHS,
  now: Date = new Date(),
): MonthlyHoursPoint[] {
  const buckets = buildMonthBuckets(months, now);
  const totals = new Map(buckets.map((bucket) => [bucket.month, 0]));

  watchedOnly(items).forEach((item) => {
    const date = parseWatchedAt(item.watchedAt);
    if (!date) {
      return;
    }

    const key = monthKey(date);
    if (!totals.has(key)) {
      return;
    }

    totals.set(key, (totals.get(key) ?? 0) + validRuntime(item.runtimeMinutes));
  });

  return buckets.map((bucket) => ({
    month: bucket.month,
    label: bucket.label,
    hours: Math.round(((totals.get(bucket.month) ?? 0) / 60) * 100) / 100,
  }));
}

/** Distinct watched days per month for the last `months` months. */
export function activeDaysPerMonth(
  items: readonly AnalyticsItem[],
  months = DEFAULT_MONTHS,
  now: Date = new Date(),
): MonthlyActiveDaysPoint[] {
  const buckets = buildMonthBuckets(months, now);
  const days = new Map<string, Set<string>>(
    buckets.map((bucket) => [bucket.month, new Set<string>()]),
  );

  watchedOnly(items).forEach((item) => {
    const date = parseWatchedAt(item.watchedAt);
    if (!date) {
      return;
    }

    const key = monthKey(date);
    const bucketDays = days.get(key);
    if (bucketDays) {
      bucketDays.add(dayKey(date));
    }
  });

  return buckets.map((bucket) => ({
    month: bucket.month,
    label: bucket.label,
    activeDays: days.get(bucket.month)?.size ?? 0,
  }));
}

/**
 * Consecutive watched days ending today. If nothing was watched today the
 * streak may still be alive from yesterday; anything older counts as broken.
 */
export function currentStreak(
  items: readonly AnalyticsItem[],
  now: Date = new Date(),
): number {
  const activeDays = new Set<string>();

  watchedOnly(items).forEach((item) => {
    const date = parseWatchedAt(item.watchedAt);
    if (date) {
      activeDays.add(dayKey(date));
    }
  });

  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  if (!activeDays.has(dayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);

    if (!activeDays.has(dayKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (activeDays.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

/** Longest run of consecutive watched days in the whole history. */
export function longestStreak(items: readonly AnalyticsItem[]): number {
  const dayNumbers = new Set<number>();

  watchedOnly(items).forEach((item) => {
    const date = parseWatchedAt(item.watchedAt);
    if (date) {
      dayNumbers.add(dayNumber(date));
    }
  });

  const sorted = [...dayNumbers].sort((left, right) => left - right);
  let longest = 0;
  let run = 0;
  let previous: number | null = null;

  sorted.forEach((day) => {
    run = previous !== null && day === previous + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  });

  return longest;
}
