import 'expo-sqlite/localStorage/install';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { appConfig } from '@/lib/config';
import type { Database } from '@/lib/database.types';
import { fetchWithTimeout } from '@/lib/fetchWithTimeout';

export type DB = SupabaseClient<Database>;

/**
 * The single Supabase client. Only created when the EXPO_PUBLIC_ config is valid;
 * otherwise the root layout shows the Setup screen and never calls this.
 */
let client: DB | null = null;

export function getSupabase(): DB {
  if (!appConfig.ok) throw new Error('Supabase is not configured');
  if (!client) {
    client = createClient<Database>(
      appConfig.config.supabaseUrl,
      appConfig.config.supabaseAnonKey,
      {
        global: { fetch: fetchWithTimeout },
        auth: {
          storage: localStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
          flowType: 'pkce',
        },
      },
    );
    // Refresh tokens only while the app is in the foreground.
    if (Platform.OS !== 'web') {
      AppState.addEventListener('change', (state) => {
        if (state === 'active') client?.auth.startAutoRefresh();
        else client?.auth.stopAutoRefresh();
      });
    }
  }
  return client;
}
