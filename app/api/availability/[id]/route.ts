import { NextRequest, NextResponse } from 'next/server';

import type { MovieAvailability, WatchProvider } from '@/lib/availability';

export const dynamic = 'force-dynamic';

const CACHE_SECONDS = 60 * 60;
const DEFAULT_REGION = 'BD';
const REGION_PATTERN = /^[A-Z]{2}$/;

type TmdbWatchProvider = {
  provider_id?: number;
  provider_name?: string;
  logo_path?: string | null;
  display_priority?: number;
};

type TmdbWatchProviderRegion = {
  link?: string;
  flatrate?: TmdbWatchProvider[];
  rent?: TmdbWatchProvider[];
  buy?: TmdbWatchProvider[];
};

type TmdbWatchProvidersResponse = {
  id?: number;
  results?: Record<string, TmdbWatchProviderRegion>;
};

function getTmdbAuth() {
  const apiKey =
    process.env.TMDB_API_KEY;
  const bearerToken =
    process.env.TMDB_BEARER_TOKEN ?? process.env.TMDB_API_READ_ACCESS_TOKEN;

  return { apiKey, bearerToken };
}

function mapProviders(providers?: TmdbWatchProvider[]): WatchProvider[] {
  if (!Array.isArray(providers)) {
    return [];
  }

  const seen = new Set<number>();

  return providers.flatMap((provider) => {
    if (
      typeof provider.provider_id !== 'number' ||
      typeof provider.provider_name !== 'string' ||
      seen.has(provider.provider_id)
    ) {
      return [];
    }

    seen.add(provider.provider_id);

    return [
      {
        id: provider.provider_id,
        name: provider.provider_name,
        logoPath: provider.logo_path ?? null,
      },
    ];
  });
}

function safeLink(link?: string) {
  return typeof link === 'string' && link.startsWith('https://') ? link : null;
}

function emptyAvailability(region: string): MovieAvailability {
  return {
    region,
    hasData: false,
    link: null,
    flatrate: [],
    rent: [],
    buy: [],
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: 'Invalid movie id.' }, { status: 400 });
  }

  const movieId = Number(id);
  if (!Number.isSafeInteger(movieId) || movieId <= 0) {
    return NextResponse.json({ error: 'Invalid movie id.' }, { status: 400 });
  }

  const region =
    request.nextUrl.searchParams.get('region')?.trim() ?? DEFAULT_REGION;
  if (!REGION_PATTERN.test(region)) {
    return NextResponse.json(
      { error: 'Region must be a two-letter uppercase country code.' },
      { status: 400 },
    );
  }

  const { apiKey, bearerToken } = getTmdbAuth();
  if (!apiKey && !bearerToken) {
    return NextResponse.json(
      {
        error:
          'TMDB credentials are missing. Set TMDB_API_KEY or TMDB_BEARER_TOKEN.',
      },
      { status: 500 },
    );
  }

  const url = new URL(
    `https://api.themoviedb.org/3/movie/${movieId}/watch/providers`,
  );
  if (apiKey) {
    url.searchParams.set('api_key', apiKey);
  }

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
      },
      next: { revalidate: CACHE_SECONDS },
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to reach TMDB.' },
      { status: 502 },
    );
  }

  if (!response.ok) {
    const tmdbError = (await response.json().catch(() => null)) as {
      status_message?: string;
    } | null;

    return NextResponse.json(
      {
        error:
          response.status === 404
            ? 'Movie not found.'
            : (tmdbError?.status_message ??
              'Failed to fetch streaming availability.'),
      },
      { status: response.status === 404 ? 404 : 502 },
    );
  }

  const payload = (await response
    .json()
    .catch(() => null)) as TmdbWatchProvidersResponse | null;

  if (!payload) {
    return NextResponse.json(
      { error: 'TMDB returned an invalid availability response.' },
      { status: 502 },
    );
  }

  const regionData = payload.results?.[region];
  const flatrate = mapProviders(regionData?.flatrate);
  const rent = mapProviders(regionData?.rent);
  const buy = mapProviders(regionData?.buy);
  const hasData = flatrate.length > 0 || rent.length > 0 || buy.length > 0;

  const availability: MovieAvailability = hasData
    ? {
        region,
        hasData,
        link: safeLink(regionData?.link),
        flatrate,
        rent,
        buy,
      }
    : emptyAvailability(region);

  return NextResponse.json(availability, {
    headers: {
      'Cache-Control': `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=86400`,
    },
  });
}
