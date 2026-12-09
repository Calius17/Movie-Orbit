import Link from 'next/link';
import { Film } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className='mx-auto flex min-h-[70vh] w-full max-w-[1120px] items-center justify-center px-4 py-16 sm:px-6 lg:px-8'>
      <div className='w-full max-w-md rounded-3xl border border-white/10 bg-slate-950/70 p-8 text-center backdrop-blur'>
        <div className='mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/20 bg-cyan-400/10 text-cyan-300'>
          <Film className='h-6 w-6' />
        </div>
        <h1 className='text-2xl font-semibold text-white'>Page not found</h1>
        <p className='mt-2 text-sm text-slate-300'>
          The movie or page you are looking for does not exist or may have been
          moved.
        </p>
        <div className='mt-6 flex flex-wrap justify-center gap-3'>
          <Link href='/'>
            <Button variant='accent'>Go home</Button>
          </Link>
          <Link href='/browse'>
            <Button variant='outline'>Browse movies</Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
