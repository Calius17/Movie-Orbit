'use client';

import Link from 'next/link';
import { Film, Users } from 'lucide-react';

import { AdminReviewsPanel } from '@/components/admin-reviews';
import { PageShell } from '@/components/page-shell';
import { useMovieOrbitState } from '@/components/movie-orbit-state';
import { Card, CardContent } from '@/components/ui/card';

export default function AdminPage() {
  const { state } = useMovieOrbitState();
  const isStaff = state.role === 'admin' || state.role === 'moderator';

  if (!state.isAuthenticated) {
    return (
      <PageShell
        eyebrow='Staff'
        title='Staff dashboard is restricted.'
        description='Moderation tools stay behind authenticated admin or moderator accounts.'
      >
        <Card className='border-white/10 bg-slate-950/85 text-white'>
          <CardContent className='space-y-4 p-6'>
            <p className='text-sm leading-7 text-slate-300'>
              Sign in with an admin or moderator account to manage reviews and
              moderation.
            </p>
            <div className='flex flex-wrap gap-3'>
              <Link
                href='/login?next=%2Fadmin'
                className='inline-flex h-11 items-center justify-center rounded-full border border-white/10 bg-white/5 px-5 text-sm text-white transition hover:bg-white/10'
              >
                Log in
              </Link>
              <Link
                href='/signup'
                className='inline-flex h-11 items-center justify-center rounded-full bg-white px-5 text-sm font-medium text-slate-950 transition hover:bg-slate-100'
              >
                Sign up
              </Link>
            </div>
          </CardContent>
        </Card>
      </PageShell>
    );
  }

  if (!isStaff) {
    return (
      <PageShell
        eyebrow='Staff'
        title='Staff access required.'
        description='Only accounts with admin or moderator access can open this moderation workspace.'
      >
        <Card className='border-white/10 bg-slate-950/85 text-white'>
          <CardContent className='space-y-4 p-6'>
            <p className='text-sm leading-7 text-slate-300'>
              Switch to an admin or moderator account in your profile session to
              continue.
            </p>
            <Link
              href='/login'
              className='inline-flex h-11 items-center justify-center rounded-full bg-white px-5 text-sm font-medium text-slate-950 transition hover:bg-slate-100'
            >
              Go to login
            </Link>
          </CardContent>
        </Card>
      </PageShell>
    );
  }

  return (
    <PageShell
      eyebrow='Staff'
      title='Moderation and safety operations in one place.'
      description='A clean staff dashboard for admin and moderators, separate from customer flows.'
    >
      <div className='grid gap-6 xl:grid-cols-[0.75fr,1.25fr]'>
        <div
          id='staff-overview'
          className='grid gap-4 sm:grid-cols-2 xl:grid-cols-1'
        >
          {[
            { label: 'Tracked titles', value: state.watchlist.length, icon: Film },
            { label: 'Current role', value: state.role, icon: Users },
          ].map((item) => (
            <Card
              key={item.label}
              className='border-white/10 bg-slate-950/85 text-white'
            >
              <CardContent className='space-y-2 p-5'>
                <div className='flex items-center justify-between text-xs uppercase tracking-[0.18em] text-slate-400'>
                  <span>{item.label}</span>
                  <item.icon className='h-4 w-4' />
                </div>
                <p className='text-3xl font-semibold'>{item.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className='space-y-4'>
          <div id='moderation-queue'>
            <AdminReviewsPanel />
          </div>
        </div>
      </div>
    </PageShell>
  );
}
