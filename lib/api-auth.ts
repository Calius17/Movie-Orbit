import type { User } from '@supabase/supabase-js';

import { createClient } from '@/lib/supabase/server';
import type { Profile } from '@/lib/types';

export type ApiSession = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  user: User | null;
  profile: Profile | null;
};

export async function getApiSession(): Promise<ApiSession> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return { supabase, user: null, profile: null };
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    console.error('Failed to load profile for API session:', profileError);
  }

  return { supabase, user, profile: profile ?? null };
}

export function isStaffProfile(profile: Profile | null) {
  return profile?.role === 'admin' || profile?.role === 'moderator';
}

export function getApiDisplayName(user: User, profile: Profile | null) {
  const profileName = profile?.display_name?.trim();
  if (profileName) {
    return profileName;
  }

  const metadataName = user.user_metadata?.display_name;
  if (typeof metadataName === 'string' && metadataName.trim()) {
    return metadataName.trim();
  }

  return user.email?.split('@')[0]?.trim() || 'Movie fan';
}
