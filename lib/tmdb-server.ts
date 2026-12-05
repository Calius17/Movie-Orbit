export type TmdbMovie = {
  id: number;
  title: string;
  overview: string;
  backdrop_path: string | null;
  poster_path: string | null;
  release_date: string;
  vote_average: number;
  vote_count: number;
  genre_ids: number[];
};

export type TmdbMovieDetails = {
  id: number;
  title: string;
  overview: string;
  backdrop_path: string | null;
  poster_path: string | null;
  release_date: string;
  vote_average: number;
  runtime: number;
  genres: { id: number; name: string }[];
  tagline: string;
};

export type TmdbCollection = {
  title: string;
  href: string;
  movies: TmdbMovie[];
};

type TmdbResponse = {
  results?: TmdbMovie[];
};

function getTmdbCredentials() {
  const apiKey =
    process.env.TMDB_API_KEY ?? process.env.NEXT_PUBLIC_TMDB_API_KEY;
  const bearerToken =
    process.env.TMDB_BEARER_TOKEN ?? process.env.TMDB_API_READ_ACCESS_TOKEN;

  return { apiKey, bearerToken };
}

async function fetchTmdb(
  path: string,
  searchParams: Record<string, string> = {},
) {
  const { apiKey, bearerToken } = getTmdbCredentials();

  if (!apiKey && !bearerToken) {
    return [] as TmdbMovie[];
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
    next: { revalidate: 60 },
  });

  if (!response.ok) {
    return [] as TmdbMovie[];
  }

  const payload = (await response.json()) as TmdbResponse;
  return (payload.results ?? []).filter((movie) => movie.title);
}

export async function getTmdbMovieDetails(
  movieId: number,
): Promise<TmdbMovieDetails> {
  const { apiKey, bearerToken } = getTmdbCredentials();

  if (!apiKey && !bearerToken) {
    throw new Error(
      'TMDB credentials are missing. Set TMDB_API_KEY or TMDB_BEARER_TOKEN.',
    );
  }

  const url = new URL(`https://api.themoviedb.org/3/movie/${movieId}`);
  if (apiKey) {
    url.searchParams.set('api_key', apiKey);
  }
  url.searchParams.set('language', 'en-US');

  const response = await fetch(url.toString(), {
    headers: {
      Accept: 'application/json',
      ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
    },
    next: { revalidate: 3600 },
  });

  if (!response.ok) {
    throw new Error('Could not load movie details from TMDB.');
  }

  const movie = (await response.json()) as Partial<TmdbMovieDetails>;
  if (!movie.id || !movie.title) {
    throw new Error('TMDB returned incomplete movie details.');
  }

  return {
    id: movie.id,
    title: movie.title,
    overview: movie.overview ?? '',
    backdrop_path: movie.backdrop_path ?? null,
    poster_path: movie.poster_path ?? null,
    release_date: movie.release_date ?? '',
    vote_average: movie.vote_average ?? 0,
    runtime: movie.runtime ?? 0,
    genres: Array.isArray(movie.genres) ? movie.genres : [],
    tagline: movie.tagline ?? '',
  };
}

export async function getHomeCollections() {
  const [trending, nowPlaying, topRated, upcoming, popular] = await Promise.all(
    [
      fetchTmdb('trending/movie/week'),
      fetchTmdb('movie/now_playing', { language: 'en-US', page: '1' }),
      fetchTmdb('movie/top_rated', { language: 'en-US', page: '1' }),
      fetchTmdb('movie/upcoming', { language: 'en-US', page: '1' }),
      fetchTmdb('movie/popular', { language: 'en-US', page: '1' }),
    ],
  );

  return {
    spotlight:
      trending[0] ??
      nowPlaying[0] ??
      topRated[0] ??
      upcoming[0] ??
      popular[0] ??
      null,
    trending: trending.length ? trending.slice(0, 12) : popular.slice(0, 12),
    nowPlaying: nowPlaying.length
      ? nowPlaying.slice(0, 12)
      : popular.slice(0, 12),
    topRated: topRated.length ? topRated.slice(0, 12) : popular.slice(0, 12),
    upcoming: upcoming.length ? upcoming.slice(0, 12) : popular.slice(0, 12),
    recommended: popular.length ? popular.slice(0, 10) : topRated.slice(0, 10),
  };
}
