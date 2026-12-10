/**
 * POST /functions/v1/sync-endute
 * Callers:
 *  - pg_cron every 2 hours, with header x-sync-secret = SYNC_CRON_SECRET;
 *  - the app's pull-to-refresh, with the signed-in user's JWT (must be the bank owner).
 * Deployed with verify_jwt = false because the cron caller has no user JWT; both paths are
 * authenticated here instead.
 */
import { loadConfig, type ServerConfig } from '../_shared/config.ts';
import { adminClient, json, jsonHeaders, pickSource, resolveOwner } from '../_shared/runtime.ts';
import { recordNotConfigured, runSync, type SyncTrigger } from '../_shared/sync.ts';
import { constantTimeEqual } from '../_shared/secrets.ts';

export async function handler(req: Request, config: ServerConfig = loadConfig()): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: jsonHeaders });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const db = adminClient(config);

  // Who is calling? Authenticate before revealing anything about the owner.
  let trigger: SyncTrigger;
  let callerId: string | null = null;
  const cronSecret = req.headers.get('x-sync-secret');
  if (cronSecret !== null) {
    if (!config.syncCronSecret || !constantTimeEqual(cronSecret, config.syncCronSecret)) {
      return json({ error: 'unauthorized' }, 401);
    }
    trigger = 'cron';
  } else {
    const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!jwt) return json({ error: 'unauthorized' }, 401);
    const { data, error } = await db.auth.getUser(jwt);
    if (error || !data.user) return json({ error: 'unauthorized' }, 401);
    callerId = data.user.id;
    trigger = 'manual';
  }

  const owner = await resolveOwner(db);
  if (!owner) return json({ error: 'owner_not_set' }, 409);
  if (callerId !== null && callerId !== owner) return json({ error: 'forbidden' }, 403);

  const source = pickSource(config);
  if (!source) {
    await recordNotConfigured(db, owner, trigger);
    return json({ status: 'not_configured' });
  }

  const result = await runSync({ db, source, userId: owner, trigger });
  return json({
    status: result.status,
    accountsSynced: result.accountsSynced,
    transactionsUpserted: result.transactionsUpserted,
    schemaMismatch: result.schemaMismatch,
    errors: result.errors,
  });
}

if (import.meta.main) {
  Deno.serve((req) => handler(req));
}
