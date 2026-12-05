import { cache } from 'react';
import { redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';

import { toSessionProfile } from '@/lib/profile';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import type { Profile, Role, SessionProfile } from '@/lib/types';

type AuthContext = {
  user: User;
  profile: Profile;
  sessionProfile: SessionProfile;
};

function buildFallbackProfile(user: User): Profile {
  const metadataName = user.user_metadata?.display_name;

  return {
    id: user.id,
    email: user.email ?? null,
    display_name:
      typeof metadataName === 'string' && metadataName.trim()
        ? metadataName.trim()
        : (user.email?.split('@')[0] ?? null),
    role: 'user',
    plan: 'free',
    created_at: user.created_at,
  };
}

export const getProfile = cache(async (): Promise<AuthContext | null> => {
  const supabase = await createClient();

  if (!isSupabaseConfigured) {
    return null;
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    // A failed read used to be swallowed, silently downgrading staff to the
    // 'user' fallback and redirecting them away from /admin.
    console.error(
      `[auth] Failed to load profile for ${user.id}: ${profileError.message}`,
      profileError,
    );
  }

  const resolvedProfile = profile ?? buildFallbackProfile(user);

  return {
    user,
    profile: resolvedProfile,
    sessionProfile: toSessionProfile(resolvedProfile),
  };
});

export async function requireUser(nextPath = '/dashboard') {
  const auth = await getProfile();

  if (!auth) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  return auth;
}

export async function requireRole(roles: Role[], nextPath = '/dashboard') {
  const auth = await requireUser(nextPath);

  if (!roles.includes(auth.profile.role)) {
    redirect('/dashboard');
  }

  return auth;
}
