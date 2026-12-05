'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { ExternalLink, Info, Loader2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import {
  AVAILABILITY_REGIONS,
  STREAMING_ATTRIBUTION,
  type MovieAvailability,
  type WatchProvider,
} from '@/lib/availability';

type ProviderGroupKey = 'flatrate' | 'rent' | 'buy';

const PROVIDER_GROUPS: { key: ProviderGroupKey; label: string }[] = [
  { key: 'flatrate', label: 'Stream' },
  { key: 'rent', label: 'Rent' },
  { key: 'buy', label: 'Buy' },
];

const DEFAULT_REGION = 'BD';

function ProviderTile({ provider }: { provider: WatchProvider }) {
  const logo = provider.logoPath
    ? `https://image.tmdb.org/t/p/w92${provider.logoPath}`
    : null;

  return (
    <div className='flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2.5'>
      <div className='relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white'>
        {logo ? (
          <Image
            src={logo}
            alt={`${provider.name} logo`}
            width={44}
            height={44}
            unoptimized
            className='h-full w-full object-contain p-1'
          />
        ) : (
          <span className='text-sm font-semibold text-slate-900'>
            {provider.name.slice(0, 1)}
          </span>
        )}
      </div>
      <span className='text-sm font-medium leading-snug text-white'>
        {provider.name}
      </span>
    </div>
  );
}

export function MovieAvailability({ movieId }: { movieId: number }) {
  const [region, setRegion] = useState<string>(DEFAULT_REGION);
  const [availability, setAvailability] = useState<MovieAvailability | null>(
    null,
  );
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );

  useEffect(() => {
    const controller = new AbortController();
    let ignore = false;

    async function loadAvailability() {
      setStatus('loading');

      try {
        const response = await fetch(
          `/api/availability/${movieId}?region=${region}`,
          {
            cache: 'no-store',
            signal: controller.signal,
          },
        );
        const payload = (await response.json()) as MovieAvailability & {
          error?: string;
        };

        if (!response.ok) {
          throw new Error(
            payload.error ?? 'Unable to load streaming availability.',
          );
        }

        if (!ignore) {
          setAvailability(payload);
          setStatus('ready');
        }
      } catch {
        if (!ignore) {
          setAvailability(null);
          setStatus('error');
        }
      }
    }

    void loadAvailability();

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [movieId, region]);

  const showProviders =
    status === 'ready' && availability !== null && availability.hasData;
  const showEmpty = status === 'ready' && !showProviders;

  return (
    <section className='space-y-4'>
      <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
        <div>
          <h2 className='text-2xl font-semibold tracking-tight text-white sm:text-3xl'>
            Where to watch
          </h2>
          <p className='mt-1 text-sm text-slate-400'>
            Stream, rent or buy from a provider. We link out and never host
            video.
          </p>
        </div>
        <label className='flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-slate-400'>
          Region
          <Select
            aria-label='Streaming region'
            value={region}
            onChange={(event) => setRegion(event.target.value)}
            className='h-10 w-[9.5rem] normal-case tracking-normal'
          >
            {AVAILABILITY_REGIONS.map((option) => (
              <option key={option.code} value={option.code}>
                {option.code} · {option.label}
              </option>
            ))}
          </Select>
        </label>
      </div>

      <Card className='border-white/10 bg-slate-950/85 text-white'>
        <CardContent className='space-y-5 p-5'>
          {status === 'loading' ? (
            <div className='flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-5 text-sm text-slate-300'>
              <Loader2 className='h-5 w-5 animate-spin' />
              Checking where to watch...
            </div>
          ) : status === 'error' ? (
            <div className='rounded-2xl border border-dashed border-white/10 bg-white/5 p-5'>
              <p className='flex items-center gap-2 text-sm font-medium text-white'>
                <Info className='h-4 w-4 text-sky-300' />
                Streaming information is temporarily unavailable.
              </p>
              <p className='mt-1 text-sm text-slate-400'>
                Please try again in a moment.
              </p>
            </div>
          ) : showProviders && availability ? (
            <div className='grid gap-4 md:grid-cols-3'>
              {PROVIDER_GROUPS.map((group) => {
                const providers = availability[group.key];

                if (!providers.length) {
                  return null;
                }

                return (
                  <div key={group.key} className='space-y-2'>
                    <div className='flex items-center gap-2'>
                      <p className='text-xs font-semibold uppercase tracking-[0.18em] text-slate-400'>
                        {group.label}
                      </p>
                      <Badge variant='secondary'>{providers.length}</Badge>
                    </div>
                    <div className='grid gap-2'>
                      {providers.map((provider) => (
                        <ProviderTile
                          key={`${group.key}:${provider.id}`}
                          provider={provider}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : showEmpty ? (
            <div className='rounded-2xl border border-dashed border-white/10 bg-white/5 p-5'>
              <p className='flex items-center gap-2 text-sm font-medium text-white'>
                <Info className='h-4 w-4 text-sky-300' />
                No streaming information available for this region
              </p>
              <p className='mt-1 text-sm text-slate-400'>
                Try a different region from the selector above.
              </p>
            </div>
          ) : null}

          <div className='flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4'>
            {showProviders && availability?.link ? (
              <a
                href={availability.link}
                target='_blank'
                rel='noopener noreferrer'
                className='inline-flex items-center gap-2 text-sm font-medium text-sky-300 transition hover:text-sky-200'
              >
                View all options
                <ExternalLink className='h-4 w-4' />
              </a>
            ) : (
              <span />
            )}
            <p className='text-xs text-slate-400'>{STREAMING_ATTRIBUTION}</p>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
