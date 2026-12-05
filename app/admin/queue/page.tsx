'use client';

import Link from 'next/link';

import { AdminReviewsPanel } from '@/components/admin-reviews';
import { PageShell } from '@/components/page-shell';
import { useMovieOrbitState } from '@/components/movie-orbit-state';
import { Card, CardContent } from '@/components/ui/card';

export default function AdminQueuePage() {
  const { state } = useMovieOrbitState();
  const isStaff = state.role === 'admin' || state.role === 'moderator';

  if (!state.isAuthenticated || !isStaff) {
    return (
      <PageShell
        eyebrow='Staff'
        title='Staff access required.'
        description='Only admin and moderator accounts can view the moderation queue.'
      >
        <Card className='border-white/10 bg-slate-950/85 text-white'>
          <CardContent className='space-y-4 p-6'>
            <p className='text-sm text-slate-300'>
              Use a staff account to continue.
            </p>
            <Link
              href='/dashboard'
              className='inline-flex h-11 items-center justify-center rounded-full bg-white px-5 text-sm font-medium text-slate-950 transition hover:bg-slate-100'
            >
              Back to dashboard
            </Link>
          </CardContent>
        </Card>
      </PageShell>
    );
  }

  return (
    <PageShell
      eyebrow='Staff'
      title='Moderation queue'
      description='Review real member reviews and hide or remove content that breaks the rules.'
    >
      <AdminReviewsPanel />
    </PageShell>
  );
}
