import { describe, expect, it } from 'vitest';

import {
  buildGenreNameMap,
  buildGenreProfile,
  collectOwnedTmdbIds,
  excludeOwnedCandidates,
  explainReason,
  isColdStart,
  pickTopGenres,
  scoreCandidate,
  type RecommendationItem,
  type RecommendationReview,
} from '@/lib/recommendations';

const DRAMA = { id: 18, name: 'Drama' };
const THRILLER = { id: 53, name: 'Thriller' };
const COMEDY = { id: 35, name: 'Comedy' };
const ROMANCE = { id: 10749, name: 'Romance' };

function item(
  overrides: Partial<RecommendationItem> = {},
): RecommendationItem {
  return {
    tmdbId: 1,
    title: 'Test movie',
    genres: [],
    status: 'plan',
    ...overrides,
  };
}

function review(
  overrides: Partial<RecommendationReview> = {},
): RecommendationReview {
  return {
    tmdbId: 1,
    rating: 8,
    ...overrides,
  };
}

describe('buildGenreProfile', () => {
  it('adds the watched, watching and plan status weights per genre', () => {
    const profile = buildGenreProfile(
      [
        item({ tmdbId: 1, genres: [DRAMA, THRILLER], status: 'watched' }),
        item({ tmdbId: 2, genres: [DRAMA], status: 'watching' }),
        item({ tmdbId: 3, genres: [COMEDY], status: 'plan' }),
      ],
      [],
    );

    expect(profile[DRAMA.id]).toBeCloseTo(1.6, 10);
    expect(profile[THRILLER.id]).toBe(1);
    expect(profile[COMEDY.id]).toBeCloseTo(0.2, 10);
  });

  it('boosts genres of a highly rated review', () => {
    const profile = buildGenreProfile(
      [item({ tmdbId: 7, genres: [DRAMA, THRILLER], status: 'watched' })],
      [review({ tmdbId: 7, rating: 9 })],
    );

    expect(profile[DRAMA.id]).toBeCloseTo(2.5, 10);
    expect(profile[THRILLER.id]).toBeCloseTo(2.5, 10);
  });

  it('adds a smaller boost for a 6-7 rating', () => {
    const profile = buildGenreProfile(
      [item({ tmdbId: 7, genres: [DRAMA], status: 'watched' })],
      [review({ tmdbId: 7, rating: 7 })],
    );

    expect(profile[DRAMA.id]).toBeCloseTo(1.5, 10);
  });

  it('penalises genres of a low rated review', () => {
    const profile = buildGenreProfile(
      [item({ tmdbId: 7, genres: [DRAMA, THRILLER], status: 'watched' })],
      [review({ tmdbId: 7, rating: 3 })],
    );

    expect(profile[DRAMA.id]).toBe(0);
    expect(profile[THRILLER.id]).toBe(0);
  });

  it('uses genres resolved for a review that is not in the watchlist', () => {
    const profile = buildGenreProfile(
      [],
      [review({ tmdbId: 99, rating: 10, genres: [ROMANCE] })],
    );

    expect(profile[ROMANCE.id]).toBeCloseTo(1.5, 10);
  });

  it('ignores review genres when neither the item nor the review has genres', () => {
    const profile = buildGenreProfile([], [review({ tmdbId: 99, rating: 9 })]);

    expect(profile).toEqual({});
  });
});

describe('pickTopGenres', () => {
  it('returns only positive genres in descending weight order', () => {
    expect(
      pickTopGenres({ [DRAMA.id]: 1, [THRILLER.id]: 3, [COMEDY.id]: 0 }, 3),
    ).toEqual([THRILLER.id, DRAMA.id]);
  });

  it('breaks ties by ascending genre id and respects the limit', () => {
    expect(pickTopGenres({ 53: 2, 18: 2, 35: 1 }, 2)).toEqual([18, 53]);
    expect(pickTopGenres({ 53: 2, 18: 2, 35: 1 }, 0)).toEqual([]);
  });
});

describe('scoreCandidate', () => {
  it('normalises genre overlap and adds vote and similar-list signals', () => {
    const score = scoreCandidate(
      { id: 10, genre_ids: [DRAMA.id, THRILLER.id], vote_average: 8 },
      { [DRAMA.id]: 2, [THRILLER.id]: 1 },
      true,
    );

    expect(score).toBeCloseTo(1 + 0.24 + 0.4, 10);
  });

  it('clamps the vote average and gives no genre score without a profile', () => {
    expect(scoreCandidate({ vote_average: 20 }, {}, false)).toBeCloseTo(0.3, 10);
    expect(scoreCandidate({ vote_average: -5 }, {}, false)).toBe(0);
    expect(scoreCandidate({ genre_ids: [DRAMA.id], vote_average: 10 }, {}, false)).toBeCloseTo(
      0.3,
      10,
    );
  });

  it('accepts full genre objects as well as genre ids', () => {
    const score = scoreCandidate(
      { genres: [{ id: DRAMA.id }], vote_average: 0 },
      { [DRAMA.id]: 4 },
      false,
    );

    expect(score).toBeCloseTo(1, 10);
  });
});

describe('buildGenreNameMap', () => {
  it('maps ids to trimmed names and skips malformed genres', () => {
    expect(
      buildGenreNameMap([
        { genres: [{ id: DRAMA.id, name: ' Drama ' }, { id: 0, name: '' }] },
        { genres: [THRILLER] },
      ]),
    ).toEqual({ [DRAMA.id]: 'Drama', [THRILLER.id]: 'Thriller' });
  });
});

describe('explainReason', () => {
  const profile = { [DRAMA.id]: 2, [THRILLER.id]: 1.5, [COMEDY.id]: 1 };
  const genreNames = { 18: 'Drama', 53: 'Thriller', 35: 'Comedy' };

  it('uses the seed review for similar-list recommendations', () => {
    expect(
      explainReason(
        { id: 50, genre_ids: [DRAMA.id] },
        profile,
        {
          genreNames,
          seed: { title: 'Inception', rating: 9 },
          fromFavouriteSimilar: true,
        },
      ),
    ).toBe('Because you rated Inception 9/10');
  });

  it('falls back to a like message when the seed has no rating', () => {
    expect(
      explainReason(
        { id: 50 },
        profile,
        {
          seed: { title: 'Arrival', rating: 0 },
          fromFavouriteSimilar: true,
        },
      ),
    ).toBe('Because you liked Arrival');
  });

  it('names the strongest overlapping genres', () => {
    expect(
      explainReason(
        { id: 50, genre_ids: [DRAMA.id, THRILLER.id, 999] },
        profile,
        { genreNames },
      ),
    ).toBe('Matches your taste for Drama and Thriller');
  });

  it('uses the fallback text when nothing matches', () => {
    expect(
      explainReason({ id: 50, genre_ids: [999] }, profile, {
        genreNames,
        fallback: 'Popular with movie fans',
      }),
    ).toBe('Popular with movie fans');
  });
});

describe('cold start and owned-title filtering', () => {
  it('reports a cold start only without items and reviews', () => {
    expect(isColdStart([], [])).toBe(true);
    expect(isColdStart([item()], [])).toBe(false);
    expect(isColdStart([], [review()])).toBe(false);
  });

  it('collects watchlist and reviewed ids as owned titles', () => {
    const owned = collectOwnedTmdbIds(
      [item({ tmdbId: 1 }), item({ tmdbId: 2 })],
      [review({ tmdbId: 2 }), review({ tmdbId: 3 })],
    );

    expect([...owned].sort((left, right) => left - right)).toEqual([1, 2, 3]);
  });

  it('excludes owned titles from candidate lists while keeping order', () => {
    const candidates = [
      { id: 1, title: 'Owned watchlist' },
      { id: 2, title: 'New' },
      { id: 3, title: 'Owned review' },
      { id: 4, title: 'Also new' },
    ];

    expect(
      excludeOwnedCandidates(candidates, new Set([1, 3])).map(
        (candidate) => candidate.title,
      ),
    ).toEqual(['New', 'Also new']);
  });
});
