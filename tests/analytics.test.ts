import { describe, expect, it } from 'vitest';

import {
  activeDaysPerMonth,
  currentStreak,
  genreBreakdown,
  longestStreak,
  monthlyHours,
  titlesWatched,
  totalHours,
  type AnalyticsItem,
} from '@/lib/analytics';

const NOW = new Date(2026, 5, 15, 12, 0, 0);

function watched(
  watchedAt: string | null,
  overrides: Partial<AnalyticsItem> = {},
): AnalyticsItem {
  return {
    status: 'watched',
    runtimeMinutes: 120,
    watchedAt,
    genres: [],
    ...overrides,
  };
}

describe('totalHours', () => {
  it('sums watched runtime and ignores other statuses and invalid runtimes', () => {
    const items: AnalyticsItem[] = [
      watched('2026-06-01T20:00:00', { runtimeMinutes: 90 }),
      watched('2026-06-02T20:00:00', { runtimeMinutes: 30 }),
      watched('2026-06-03T20:00:00', { runtimeMinutes: null }),
      watched('2026-06-04T20:00:00', { runtimeMinutes: -10 }),
      watched('2026-06-05T20:00:00', { runtimeMinutes: 600, status: 'plan' }),
      watched('2026-06-06T20:00:00', { runtimeMinutes: 600, status: 'watching' }),
    ];

    expect(totalHours(items)).toBe(2);
  });

  it('rounds to two decimal places', () => {
    expect(
      totalHours([watched('2026-06-01T20:00:00', { runtimeMinutes: 100 })]),
    ).toBe(1.67);
  });
});

describe('titlesWatched', () => {
  it('counts only watched titles', () => {
    expect(
      titlesWatched([
        watched('2026-06-01T20:00:00'),
        watched('2026-06-02T20:00:00'),
        watched(null, { status: 'plan' }),
        watched(null, { status: 'watching' }),
      ]),
    ).toBe(2);
  });
});

describe('genreBreakdown', () => {
  it('counts each genre once per watched title and sorts by count', () => {
    const drama = { id: 18, name: 'Drama' };
    const thriller = { id: 53, name: 'Thriller' };

    const breakdown = genreBreakdown([
      watched('2026-06-01T20:00:00', { genres: [drama, thriller, drama] }),
      watched('2026-06-02T20:00:00', { genres: [drama] }),
      watched('2026-06-03T20:00:00', {
        genres: [{ id: 35, name: 'Comedy' }],
        status: 'plan',
      }),
    ]);

    expect(breakdown).toEqual([
      { id: 18, name: 'Drama', count: 2 },
      { id: 53, name: 'Thriller', count: 1 },
    ]);
  });

  it('respects the limit', () => {
    const breakdown = genreBreakdown(
      [
        watched('2026-06-01T20:00:00', {
          genres: [
            { id: 18, name: 'Drama' },
            { id: 53, name: 'Thriller' },
          ],
        }),
      ],
      1,
    );

    expect(breakdown).toHaveLength(1);
  });
});

describe('monthlyHours', () => {
  it('returns oldest-first, zero-filled month buckets with rounded hours', () => {
    expect(
      monthlyHours(
        [
          watched('2026-04-10T20:00:00', { runtimeMinutes: 60 }),
          watched('2026-06-01T20:00:00', { runtimeMinutes: 120 }),
          watched('2026-06-05T20:00:00', { runtimeMinutes: 60 }),
          watched('2026-03-10T20:00:00', { runtimeMinutes: 120 }),
          watched(null),
        ],
        3,
        NOW,
      ),
    ).toEqual([
      { month: '2026-04', label: 'Apr', hours: 1 },
      { month: '2026-05', label: 'May', hours: 0 },
      { month: '2026-06', label: 'Jun', hours: 3 },
    ]);
  });

  it('fills buckets across a year boundary', () => {
    expect(
      monthlyHours(
        [watched('2025-12-15T20:00:00', { runtimeMinutes: 30 })],
        3,
        new Date(2026, 0, 15, 12),
      ),
    ).toEqual([
      { month: '2025-11', label: 'Nov', hours: 0 },
      { month: '2025-12', label: 'Dec', hours: 0.5 },
      { month: '2026-01', label: 'Jan', hours: 0 },
    ]);
  });
});

describe('activeDaysPerMonth', () => {
  it('counts distinct watched days per month', () => {
    expect(
      activeDaysPerMonth(
        [
          watched('2026-06-10T09:00:00'),
          watched('2026-06-10T21:00:00'),
          watched('2026-06-11T21:00:00'),
          watched('2026-05-20T21:00:00'),
          watched('2026-06-12T21:00:00', { status: 'plan' }),
        ],
        3,
        NOW,
      ),
    ).toEqual([
      { month: '2026-04', label: 'Apr', activeDays: 0 },
      { month: '2026-05', label: 'May', activeDays: 1 },
      { month: '2026-06', label: 'Jun', activeDays: 2 },
    ]);
  });
});

describe('currentStreak', () => {
  it('counts consecutive days ending today', () => {
    expect(
      currentStreak(
        [
          watched('2026-06-15T09:00:00'),
          watched('2026-06-14T09:00:00'),
          watched('2026-06-13T09:00:00'),
        ],
        NOW,
      ),
    ).toBe(3);
  });

  it('stops at the first gap', () => {
    expect(
      currentStreak(
        [
          watched('2026-06-15T09:00:00'),
          watched('2026-06-14T09:00:00'),
          watched('2026-06-12T09:00:00'),
        ],
        NOW,
      ),
    ).toBe(2);
  });

  it('keeps a streak alive when only yesterday was watched', () => {
    expect(currentStreak([watched('2026-06-14T09:00:00')], NOW)).toBe(1);
  });

  it('returns zero when the last watched day is older than yesterday', () => {
    expect(currentStreak([watched('2026-06-13T09:00:00')], NOW)).toBe(0);
    expect(currentStreak([], NOW)).toBe(0);
  });

  it('counts a calendar day once and ignores non-watched titles', () => {
    expect(
      currentStreak(
        [
          watched('2026-06-15T09:00:00'),
          watched('2026-06-15T21:00:00'),
          watched('2026-06-14T21:00:00', { status: 'watching' }),
        ],
        NOW,
      ),
    ).toBe(1);
  });
});

describe('longestStreak', () => {
  it('finds the longest run of consecutive days anywhere in history', () => {
    expect(
      longestStreak([
        watched('2026-06-01T09:00:00'),
        watched('2026-06-02T09:00:00'),
        watched('2026-06-03T09:00:00'),
        watched('2026-06-05T09:00:00'),
        watched('2026-06-06T09:00:00'),
      ]),
    ).toBe(3);
  });

  it('returns zero without watched dates', () => {
    expect(longestStreak([watched(null), watched(null, { status: 'plan' })])).toBe(
      0,
    );
  });
});
