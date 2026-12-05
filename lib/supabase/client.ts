import { createBrowserClient } from '@supabase/ssr';

import {
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
} from '@/lib/supabase/config';
import type { Database } from '@/lib/types';

if (!isSupabaseConfigured) {
  console.warn(
    'Supabase environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
  );
}

export function createClient() {
  return createBrowserClient<Database>(
    supabaseUrl || 'https://placeholder.supabase.co',
    supabaseAnonKey || 'placeholder-anon-key',
  );
}

export const supabase = createClient();
