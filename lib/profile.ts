import type { Profile, SessionProfile } from '@/lib/types';

export function toSessionProfile(profile: Profile): SessionProfile {
  const fallbackName = profile.email?.split('@')[0] ?? 'Movie fan';

  return {
    id: profile.id,
    email: profile.email ?? '',
    displayName: profile.display_name?.trim() || fallbackName,
    role: profile.role,
    plan: profile.plan === 'adfree' ? 'ad_free' : 'free',
  };
}
