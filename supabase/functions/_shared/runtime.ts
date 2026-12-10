/** Wiring shared by the sync entry points: admin client, data source, bank owner. */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import type { ServerConfig } from './config.ts';
import { createEnduteHttpClient, type EnduteSource } from './endute.ts';
import { createFixtureSource } from './fixtures.ts';

export function adminClient(config: ServerConfig): SupabaseClient {
  if (!config.supabaseUrl || !config.serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be available to functions');
  }
  return createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Live Endute when the key is set. Fixtures only when explicitly enabled (local dev) and the key
 * is not set, so a deployed function can never serve fake bank data by accident.
 */
export function pickSource(config: ServerConfig): EnduteSource | null {
  if (config.enduteApiKey) return createEnduteHttpClient({ apiKey: config.enduteApiKey });
  if (config.useFixtures) return createFixtureSource();
  return null;
}

/**
 * The signed-in user the bank data belongs to. If nobody is marked yet and exactly one user
 * exists, that user becomes the owner (single-user app). Returns null otherwise.
 */
export async function resolveOwner(db: SupabaseClient): Promise<string | null> {
  const { data: owner, error } = await db
    .from('profiles')
    .select('id')
    .eq('is_bank_owner', true)
    .maybeSingle();
  if (error) throw new Error(`database: ${error.message}`);
  if (owner) return owner.id as string;

  const { data: profiles, error: e2 } = await db.from('profiles').select('id').limit(2);
  if (e2) throw new Error(`database: ${e2.message}`);
  if (!profiles || profiles.length !== 1) return null;
  const id = profiles[0].id as string;
  const { error: e3 } = await db.from('profiles').update({ is_bank_owner: true }).eq('id', id);
  if (e3) throw new Error(`database: ${e3.message}`);
  return id;
}

export const jsonHeaders = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: jsonHeaders });
}
