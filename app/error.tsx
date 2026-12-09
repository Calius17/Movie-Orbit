'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled application error:', error);
  }, [error]);

  return (
    <main className='mx-auto flex min-h-[70vh] w-full max-w-[1120px] items-center justify-center px-4 py-16 sm:px-6 lg:px-8'>
      <div className='w-full max-w-md rounded-3xl border border-white/10 bg-slate-950/70 p-8 text-center backdrop-blur'>
        <div className='mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/20 bg-rose-400/10 text-rose-300'>
          <AlertTriangle className='h-6 w-6' />
        </div>
        <h1 className='text-2xl font-semibold text-white'>
          Something went wrong
        </h1>
        <p className='mt-2 text-sm text-slate-300'>
          An unexpected error occurred while loading this page. You can try
          again or return home.
        </p>
        <div className='mt-6 flex flex-wrap justify-center gap-3'>
          <Button type='button' variant='accent' onClick={reset}>
            Try again
          </Button>
          <Link href='/'>
            <Button type='button' variant='outline'>
              Go home
            </Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
