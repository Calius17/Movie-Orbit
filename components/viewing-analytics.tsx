'use client';

import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Clock,
  Film,
  Flame,
  RefreshCw,
  Trophy,
} from 'lucide-react';

import { useMovieOrbitState } from '@/components/movie-orbit-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  activeDaysPerMonth,
  currentStreak,
  genreBreakdown,
  longestStreak,
  monthlyHours,
  titlesWatched,
  totalHours,
} from '@/lib/analytics';

const GENRE_COLORS = [
  '#22d3ee',
  '#818cf8',
  '#34d399',
  '#fbbf24',
  '#f472b6',
  '#60a5fa',
  '#f97316',
  '#a78bfa',
];

const TOOLTIP_CONTENT_STYLE = {
  backgroundColor: '#0b1324',
  border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 12,
  color: '#e5ecff',
  fontSize: 12,
};

const TOOLTIP_LABEL_STYLE = { color: '#e5ecff', fontWeight: 600 };
const TOOLTIP_ITEM_STYLE = { color: '#cbd5f5' };
const AXIS_TICK = { fill: '#94a3b8', fontSize: 11 };

function formatHours(value: number) {
  return value.toFixed(1);
}

function AnalyticsSkeleton() {
  return (
    <Card className='border-white/10 bg-slate-950/85 text-white' aria-hidden='true'>
      <CardContent className='space-y-4 p-5'>
        <div className='h-5 w-44 animate-pulse rounded-full bg-white/10' />
        <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className='h-24 animate-pulse rounded-2xl bg-white/5'
            />
          ))}
        </div>
        <div className='grid gap-3 lg:grid-cols-2'>
          <div className='h-64 animate-pulse rounded-2xl bg-white/5' />
          <div className='h-64 animate-pulse rounded-2xl bg-white/5' />
        </div>
      </CardContent>
    </Card>
  );
}

export function ViewingAnalytics() {
  const { state, watchlistLoading, watchlistError, refreshWatchlist } =
    useMovieOrbitState();

  if (watchlistLoading) {
    return <AnalyticsSkeleton />;
  }

  if (watchlistError) {
    return (
      <Card className='border-rose-400/20 bg-rose-500/5 text-rose-100'>
        <CardContent className='flex flex-col gap-3 p-5 text-sm sm:flex-row sm:items-center sm:justify-between'>
          <div>
            <p className='font-medium'>Viewing analytics are unavailable.</p>
            <p className='mt-1 text-rose-200/80'>{watchlistError}</p>
          </div>
          <Button
            type='button'
            variant='secondary'
            size='sm'
            onClick={() => void refreshWatchlist()}
          >
            <RefreshCw className='h-4 w-4' />
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }

  const watched = state.watchlist.filter((item) => item.status === 'watched');

  if (watched.length === 0) {
    return (
      <Card className='border-white/10 bg-slate-950/85 text-white'>
        <CardContent className='space-y-3 p-6'>
          <div className='flex items-center gap-2 text-cyan-200'>
            <Film className='h-4 w-4' />
            <p className='text-sm font-medium'>
              Mark a movie as watched to see your stats
            </p>
          </div>
          <p className='max-w-2xl text-sm leading-6 text-slate-300'>
            Hours watched, genre favourites, monthly activity and streaks appear
            here once your watchlist has a title marked as watched.
          </p>
          <div className='flex flex-wrap gap-3'>
            <Link
              href='/browse'
              className='inline-flex h-10 items-center justify-center rounded-full bg-white px-4 text-sm font-medium text-slate-950 transition hover:bg-slate-100'
            >
              Browse movies
            </Link>
            <Link
              href='/watchlist'
              className='inline-flex h-10 items-center justify-center rounded-full border border-white/10 bg-white/5 px-4 text-sm text-white transition hover:bg-white/10'
            >
              Open watchlist
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  const hours = totalHours(watched);
  const titles = titlesWatched(watched);
  const streak = currentStreak(watched);
  const bestStreak = longestStreak(watched);
  const monthly = monthlyHours(watched);
  const activeDays = activeDaysPerMonth(watched);
  const genres = genreBreakdown(watched);
  const genreTotal = genres.reduce((sum, genre) => sum + genre.count, 0);

  const stats = [
    {
      label: 'Total hours',
      value: formatHours(hours),
      helper: 'runtime of watched titles',
      icon: Clock,
    },
    {
      label: 'Titles watched',
      value: String(titles),
      helper: titles === 1 ? 'movie completed' : 'movies completed',
      icon: Film,
    },
    {
      label: 'Current streak',
      value: String(streak),
      helper: streak === 1 ? 'day in a row' : 'days in a row',
      icon: Flame,
    },
    {
      label: 'Longest streak',
      value: String(bestStreak),
      helper: bestStreak === 1 ? 'day in a row' : 'days in a row',
      icon: Trophy,
    },
  ];

  return (
    <section className='space-y-4'>
      <div className='flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4'>
        <div>
          <h2 className='text-xl font-semibold tracking-tight text-white sm:text-2xl lg:text-3xl'>
            Viewing analytics
          </h2>
          <p className='mt-1 max-w-2xl text-sm leading-6 text-slate-400'>
            Your watched titles, viewing hours and daily habits at a glance.
          </p>
        </div>
        <Badge className='w-fit rounded-full border border-cyan-300/20 bg-cyan-500/10 text-cyan-100'>
          <BarChart3 className='mr-1 h-3.5 w-3.5' />
          Last 12 months
        </Badge>
      </div>

      <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        {stats.map((stat) => (
          <Card
            key={stat.label}
            className='border-white/10 bg-slate-950/85 text-white'
          >
            <CardContent className='space-y-2 p-5'>
              <div className='flex items-center justify-between text-xs uppercase tracking-[0.18em] text-slate-400'>
                <span>{stat.label}</span>
                <stat.icon className='h-4 w-4' />
              </div>
              <div className='flex items-end gap-2'>
                <p className='text-3xl font-semibold'>{stat.value}</p>
                <p className='pb-1 text-xs text-slate-400'>{stat.helper}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className='grid gap-4 lg:grid-cols-2'>
        <Card className='border-white/10 bg-slate-950/85 text-white'>
          <CardContent className='space-y-4 p-5'>
            <div>
              <h3 className='font-semibold'>Hours per month</h3>
              <p className='text-xs text-slate-400'>
                Runtime of everything you marked watched.
              </p>
            </div>
            <div className='h-60 w-full'>
              <ResponsiveContainer width='100%' height='100%'>
                <BarChart
                  data={monthly}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray='3 3'
                    stroke='rgba(148,163,184,0.14)'
                    vertical={false}
                  />
                  <XAxis
                    dataKey='label'
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                  />
                  <YAxis
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals
                    width={44}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                    contentStyle={TOOLTIP_CONTENT_STYLE}
                    labelStyle={TOOLTIP_LABEL_STYLE}
                    itemStyle={TOOLTIP_ITEM_STYLE}
                    formatter={(value) => [
                      `${Number(value).toFixed(1)} h`,
                      'Watched',
                    ]}
                  />
                  <Bar dataKey='hours' fill='#22d3ee' radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className='border-white/10 bg-slate-950/85 text-white'>
          <CardContent className='space-y-4 p-5'>
            <div>
              <h3 className='font-semibold'>Top genres</h3>
              <p className='text-xs text-slate-400'>
                Most watched genres across your completed titles.
              </p>
            </div>
            <div className='grid gap-3 sm:grid-cols-[minmax(0,1fr),minmax(0,1fr)] sm:items-center'>
              <div className='h-52 w-full'>
                <ResponsiveContainer width='100%' height='100%'>
                  <PieChart>
                    <Pie
                      data={genres}
                      dataKey='count'
                      nameKey='name'
                      innerRadius='55%'
                      outerRadius='88%'
                      paddingAngle={2}
                      stroke='none'
                    >
                      {genres.map((genre, index) => (
                        <Cell
                          key={genre.id}
                          fill={GENRE_COLORS[index % GENRE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_CONTENT_STYLE}
                      labelStyle={TOOLTIP_LABEL_STYLE}
                      itemStyle={TOOLTIP_ITEM_STYLE}
                      formatter={(value) => [`${value} titles`, 'Watched']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className='space-y-2'>
                {genres.map((genre, index) => (
                  <li
                    key={genre.id}
                    className='flex items-center justify-between gap-2 text-sm'
                  >
                    <span className='flex min-w-0 items-center gap-2'>
                      <span
                        className='h-2.5 w-2.5 shrink-0 rounded-full'
                        style={{
                          backgroundColor:
                            GENRE_COLORS[index % GENRE_COLORS.length],
                        }}
                      />
                      <span className='truncate text-slate-200'>
                        {genre.name}
                      </span>
                    </span>
                    <span className='text-xs text-slate-400'>
                      {genre.count}
                      {genreTotal > 0
                        ? ` · ${Math.round((genre.count / genreTotal) * 100)}%`
                        : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card className='border-white/10 bg-slate-950/85 text-white lg:col-span-2'>
          <CardContent className='space-y-4 p-5'>
            <div>
              <h3 className='font-semibold'>Active days per month</h3>
              <p className='text-xs text-slate-400'>
                How many days each month had at least one title marked watched.
              </p>
            </div>
            <div className='h-60 w-full'>
              <ResponsiveContainer width='100%' height='100%'>
                <BarChart
                  data={activeDays}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray='3 3'
                    stroke='rgba(148,163,184,0.14)'
                    vertical={false}
                  />
                  <XAxis
                    dataKey='label'
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={false}
                    interval={0}
                  />
                  <YAxis
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    width={44}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                    contentStyle={TOOLTIP_CONTENT_STYLE}
                    labelStyle={TOOLTIP_LABEL_STYLE}
                    itemStyle={TOOLTIP_ITEM_STYLE}
                    formatter={(value) => [`${value} days`, 'Active']}
                  />
                  <Bar
                    dataKey='activeDays'
                    fill='#818cf8'
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
