'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { LogIn, Sparkles } from 'lucide-react';

import { useMovieOrbitState } from '@/components/movie-orbit-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { PlanTier } from '@/lib/types';

type AuthScreenProps = {
  mode: 'login' | 'signup';
  selectedPlan?: PlanTier | null;
  nextPath?: string | null;
};

function getSafeNextPath(nextPath: string | null | undefined) {
  if (nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')) {
    return nextPath;
  }

  return '/dashboard';
}

export function AuthScreen({
  mode,
  selectedPlan = null,
  nextPath = null,
}: AuthScreenProps) {
  const router = useRouter();
  const { signIn, signUp } = useMovieOrbitState();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const plan = selectedPlan === 'ad_free' ? 'ad_free' : 'free';
  const destination = getSafeNextPath(nextPath);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);
    setIsSubmitting(true);

    const result =
      mode === 'signup'
        ? await signUp(name, email, password, plan)
        : await signIn(email, password);

    setIsSubmitting(false);

    if (!result.ok) {
      setErrorMessage(result.message);
      return;
    }

    if (mode === 'signup' && result.message.includes('Check your email')) {
      setInfoMessage(result.message);
      return;
    }

    router.push(destination);
    router.refresh();
  }

  return (
    <main className='mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-6 sm:px-6 lg:px-8'>
      <div className='grid w-full items-start gap-4 md:grid-cols-[0.85fr_1fr]'>
        <section className='space-y-4 rounded-[1.35rem] border border-white/10 bg-slate-950/80 p-5 text-white shadow-[0_16px_50px_rgba(0,0,0,0.3)] sm:p-6'>
          <div className='space-y-4'>
            <Badge className='rounded-full bg-white/10 text-white'>
              <Sparkles className='mr-1 h-3.5 w-3.5' />
              Movie Orbit access
            </Badge>
            <div className='space-y-2'>
              <h1 className='text-3xl font-semibold tracking-tight text-white'>
                {mode === 'login' ? 'Welcome back' : 'Create your account'}
              </h1>
              <p className='text-sm leading-6 text-slate-300'>
                {mode === 'login'
                  ? 'Sign in to keep your watchlist, plans, and moderation workspace in one account.'
                  : 'Create a workspace account. Access is assigned automatically.'}
              </p>
            </div>
            <div className='space-y-2 text-sm text-slate-300'>
              <p className='font-medium text-white'>Secure access</p>
              <p>
                Email and password sessions are managed by Supabase and stay
                available across refreshes.
              </p>
              <p className='text-slate-400'>
                {mode === 'signup'
                  ? 'Your display name is stored on your profile.'
                  : 'Sign in with email and password to continue.'}
              </p>
            </div>
          </div>
        </section>

        <Card className='border-white/10 bg-slate-950/85 text-white shadow-[0_20px_80px_rgba(0,0,0,0.35)]'>
          <CardContent className='mx-auto w-full max-w-md space-y-4 p-5 sm:p-6'>
            <div className='space-y-2'>
              <h2 className='text-2xl font-semibold'>
                {mode === 'login' ? 'Sign in' : 'Sign up'}
              </h2>
              <p className='text-sm text-slate-300'>
                {mode === 'login'
                  ? 'Use the email and password for your Movie Orbit account.'
                  : 'Create an account with email, password, and a display name.'}
              </p>
            </div>

            <form className='space-y-4' onSubmit={onSubmit}>
              {mode === 'signup' ? (
                <label className='block space-y-2'>
                  <span className='text-xs uppercase tracking-[0.18em] text-slate-400'>
                    Display name
                  </span>
                  <Input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder='Your name'
                    autoComplete='name'
                    required
                  />
                </label>
              ) : null}

              <label className='block space-y-2'>
                <span className='text-xs uppercase tracking-[0.18em] text-slate-400'>
                  Email
                </span>
                <Input
                  type='email'
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder='name@domain.com'
                  autoComplete='email'
                  required
                />
              </label>

              <label className='block space-y-2'>
                <span className='text-xs uppercase tracking-[0.18em] text-slate-400'>
                  Password
                </span>
                <Input
                  type='password'
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder='Minimum 6 characters'
                  autoComplete={
                    mode === 'login' ? 'current-password' : 'new-password'
                  }
                  required
                />
              </label>

              {mode === 'signup' && plan === 'ad_free' ? (
                <label className='block space-y-2'>
                  <span className='text-xs uppercase tracking-[0.18em] text-slate-400'>
                    Selected plan
                  </span>
                  <div className='rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white'>
                    Ad-free plan (demo checkout)
                  </div>
                </label>
              ) : null}

              {errorMessage ? (
                <p className='rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100'>
                  {errorMessage}
                </p>
              ) : null}

              {infoMessage ? (
                <p className='rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100'>
                  {infoMessage}
                </p>
              ) : null}

              <Button
                type='submit'
                variant='accent'
                className='px-6'
                disabled={isSubmitting}
              >
                <LogIn className='h-4 w-4' />
                {isSubmitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign in'
                    : 'Create account'}
              </Button>
            </form>

            <p className='text-xs leading-6 text-slate-400'>
              {mode === 'signup'
                ? 'You can change between Free and Ad-free from the Plans page after signing up.'
                : 'Need an account? Create one with email, password, and your display name.'}
            </p>

            <p className='text-xs text-slate-500'>
              {mode === 'login' ? (
                <>
                  Need a new account?{' '}
                  <Link href='/signup' className='text-cyan-200 hover:text-cyan-100'>
                    Sign up
                  </Link>
                  .
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <Link href='/login' className='text-cyan-200 hover:text-cyan-100'>
                    Log in
                  </Link>
                  .
                </>
              )}
            </p>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
