/**
 * End-to-end sync against the LOCAL Supabase stack with synthetic fixtures.
 * Run with `npm run test:sync-local` (needs `supabase start`). Skipped otherwise.
 * Refuses to run against anything but localhost, so it can never touch real bank data.
 */
import { assert, assertEquals } from '@std/assert';
import { createClient } from '@supabase/supabase-js';

import { handler as webhookHandler } from '../endute-webhook/index.ts';
import { handler as syncHandler } from '../sync-endute/index.ts';
import { loadConfig } from './config.ts';
import type { EnduteSource } from './endute.ts';
import { createFixtureSource } from './fixtures.ts';
import { runSync } from './sync.ts';
import { signPayload } from './webhook.ts';

const url = Deno.env.get('SYNC_IT_SUPABASE_URL');
const key = Deno.env.get('SYNC_IT_SERVICE_ROLE_KEY');
const enabled = !!url && !!key && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);

function db() {
  return createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function withUser(fn: (userId: string) => Promise<void>) {
  const admin = db();
  const email = `sync-it-${crypto.randomUUID()}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  try {
    await fn(data.user.id);
  } finally {
    await admin.auth.admin.deleteUser(data.user.id);
  }
}

/** Fixture source with each account's Endute id rewritten, so tests don't collide. */
function isolatedSource(suffix: string): EnduteSource {
  const base = createFixtureSource();
  const swap = (id: string) => id.slice(0, 24) + suffix;
  const unswap = new Map<string, string>();
  return {
    listConnections: async () =>
      (await base.listConnections()).map((c) => ({ ...c, id: swap(c.id) })),
    listAccounts: async () =>
      (await base.listAccounts()).map((a) => {
        unswap.set(swap(a.id), a.id);
        return { ...a, id: swap(a.id) };
      }),
    getBalance: async (id) => ({ ...(await base.getBalance(unswap.get(id)!)), account_id: id }),
    listTransactions: async (id, from) =>
      (await base.listTransactions(unswap.get(id)!, from)).map((t) => ({ ...t, id: swap(t.id) })),
  };
}

const suffix = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);

Deno.test({
  name: 'fixture sync: rows, kinds, balances, no duplicates on resync',
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withUser(async (userId) => {
      const client = db();
      const source = isolatedSource(suffix());

      const first = await runSync({ db: client, source, userId, trigger: 'manual' });
      assertEquals(first.errors, []);
      assertEquals(first.status, 'succeeded');
      assertEquals(first.accountsSynced, 3);
      assertEquals(first.transactionsUpserted, 97);

      const second = await runSync({ db: client, source, userId, trigger: 'cron' });
      assertEquals(second.status, 'succeeded');
      assert(second.transactionsUpserted < 97, 'second sync only refetches the overlap window');

      const { data: rows } = await client
        .from('transactions')
        .select('endute_transaction_id, description, amount, kind, is_pending')
        .eq('user_id', userId);
      assertEquals(rows!.length, 97, 'no duplicates after two syncs');
      assertEquals(rows!.filter((r) => r.is_pending).length, 2);

      const kindOf = (desc: string) =>
        rows!.filter((r) => r.description === desc).map((r) => r.kind);
      assertEquals(kindOf('AMERICAN EXPRESS'), ['transfer']);
      assertEquals(kindOf('PAYMENT RECEIVED - THANK YOU'), ['transfer']);
      assertEquals(kindOf('TO RAINY DAY SAVINGS'), ['transfer']);
      assertEquals(kindOf('FROM EVERYDAY CURRENT'), ['transfer']);
      assertEquals(kindOf('TO POT HOLIDAY'), ['transfer']);
      assertEquals(kindOf('SCREWFIX DIRECT REFUND'), ['refund']);
      assertEquals(kindOf('INTEREST PAID'), ['income']);
      assertEquals(kindOf('SALARY ACME WIDGETS LTD'), ['income', 'income']);
      assert(rows!.filter((r) => r.kind === 'spend').every((r) => Number(r.amount) < 0));

      const { data: accounts } = await client
        .from('accounts')
        .select('kind, balance, is_sandbox, connection_id')
        .eq('user_id', userId)
        .order('kind');
      assertEquals(
        accounts!.map((a) => [a.kind, Number(a.balance)]),
        [
          ['credit_card', -612.4],
          ['current', 2410.6],
          ['savings', 5204.12],
        ],
      );
      assert(accounts!.every((a) => a.is_sandbox && a.connection_id));

      const { data: runs } = await client
        .from('sync_runs')
        .select('status, trigger, transactions_upserted')
        .eq('user_id', userId)
        .order('started_at');
      assertEquals(
        runs!.map((r) => [r.status, r.trigger]),
        [
          ['succeeded', 'manual'],
          ['succeeded', 'cron'],
        ],
      );
    }),
});

Deno.test({
  name: 'resync keeps pocket choices; a stale pending row is replaced',
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withUser(async (userId) => {
      const client = db();
      const s = suffix();
      const source = isolatedSource(s);
      await runSync({ db: client, source, userId, trigger: 'manual' });

      const { data: other } = await client
        .from('pockets')
        .select('id')
        .eq('user_id', userId)
        .eq('is_system', true)
        .single();
      const { data: tesco } = await client
        .from('transactions')
        .select('id')
        .eq('user_id', userId)
        .eq('kind', 'spend')
        .eq('is_pending', false)
        .limit(1)
        .single();
      await client
        .from('transactions')
        .update({ pocket_id: other!.id, category_source: 'manual' })
        .eq('id', tesco!.id);

      // Next sync: the pending Pret row has booked under a new id, so the source drops it.
      const dropPending: EnduteSource = {
        ...source,
        listTransactions: async (id, from) =>
          (await source.listTransactions(id, from)).filter(
            (t) => !(t.pending && t.description === 'PRET A MANGER'),
          ),
      };
      const res = await runSync({ db: client, source: dropPending, userId, trigger: 'manual' });
      assertEquals(res.status, 'succeeded');

      const { data: after } = await client
        .from('transactions')
        .select('pocket_id, category_source')
        .eq('id', tesco!.id)
        .single();
      assertEquals(after, { pocket_id: other!.id, category_source: 'manual' });

      const { count } = await client
        .from('transactions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('is_pending', true);
      assertEquals(count, 1);
    }),
});

Deno.test({
  name: 'a schema mismatch stops the sync and is reported',
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withUser(async (userId) => {
      const client = db();
      const source = isolatedSource(suffix());
      const { EnduteSchemaError } = await import('./endute.ts');
      const broken: EnduteSource = {
        ...source,
        listTransactions: () => Promise.reject(new EnduteSchemaError('test', ['amount: bad'])),
      };
      const res = await runSync({ db: client, source: broken, userId, trigger: 'manual' });
      assertEquals(res.schemaMismatch, true);
      assertEquals(res.status, 'failed');
      assertEquals(res.accountsSynced, 0);
    }),
});

// ---------------------------------------------------------------------------
// HTTP handlers, with injected config (test-only secrets, never real ones).
// ---------------------------------------------------------------------------

const TEST_CRON = 'test-cron-secret-not-real';
const TEST_WHSEC = 'whsec_test_only_not_real';

function cfg(extra: Record<string, string> = {}) {
  const env: Record<string, string> = {
    SUPABASE_URL: url ?? '',
    SUPABASE_SERVICE_ROLE_KEY: key ?? '',
    ...extra,
  };
  return loadConfig((k) => env[k]);
}

Deno.test({
  name: 'sync-endute: method, auth and not_configured',
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const c = cfg({ SYNC_CRON_SECRET: TEST_CRON });
    const post = (headers: Record<string, string> = {}) =>
      syncHandler(new Request('http://x/sync-endute', { method: 'POST', headers }), c);

    assertEquals((await syncHandler(new Request('http://x', { method: 'GET' }), c)).status, 405);
    assertEquals((await post()).status, 401);
    assertEquals((await post({ 'x-sync-secret': 'wrong' })).status, 401);
    assertEquals((await post({ Authorization: 'Bearer not-a-jwt' })).status, 401);
    // No cron secret configured: the cron path is closed entirely.
    const noSecret = cfg();
    assertEquals(
      (
        await syncHandler(
          new Request('http://x', { method: 'POST', headers: { 'x-sync-secret': '' } }),
          noSecret,
        )
      ).status,
      401,
    );

    const res = await post({ 'x-sync-secret': TEST_CRON });
    assertEquals(res.status, 200);
    assertEquals(await res.json(), { status: 'not_configured' });
  },
});

Deno.test({
  name: 'endute-webhook: closed without secret, verifies signatures, dedupes retries',
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  fn: async () => {
    const eventId = `evt_test_${crypto.randomUUID()}`;
    const body = JSON.stringify({
      id: eventId,
      type: 'webhook.test',
      created_at: '2026-12-10T08:00:00Z',
      data: {},
    });
    const send = async (
      c: ReturnType<typeof cfg>,
      sig?: string,
      ts = String(Math.floor(Date.now() / 1000)),
    ) => {
      const headers: Record<string, string> = { 'Endute-Webhook-Timestamp': ts };
      headers['Endute-Webhook-Signature'] = sig ?? (await signPayload(TEST_WHSEC, ts, body));
      return webhookHandler(
        new Request('http://x', { method: 'POST', headers, body }),
        c,
        () => {},
      );
    };

    // Without both the webhook secret and an Endute key, nothing is accepted.
    assertEquals((await send(cfg({ ENDUTE_WEBHOOK_SECRET: TEST_WHSEC }))).status, 503);

    const c = cfg({
      ENDUTE_WEBHOOK_SECRET: TEST_WHSEC,
      ENDUTE_API_KEY: 'edk_testtest_' + 'y'.repeat(43),
    });
    assertEquals((await send(c, 'v1=' + '0'.repeat(64))).status, 401);
    assertEquals(
      (await send(c, undefined, String(Math.floor(Date.now() / 1000) - 600))).status,
      401,
    );

    const first = await send(c);
    assertEquals(first.status, 200);
    assertEquals(await first.json(), { status: 'recorded' });
    const retry = await send(c);
    assertEquals(await retry.json(), { status: 'duplicate' });

    const admin = db();
    const { data } = await admin
      .from('webhook_events')
      .select('type, processed_at')
      .eq('id', eventId)
      .single();
    assertEquals(data!.type, 'webhook.test');
    assert(data!.processed_at);
    await admin.from('webhook_events').delete().eq('id', eventId);
  },
});

/** The fixture data presented as a real (non-sandbox) bank, plus a failed connection to it. */
function realSource(s: string): EnduteSource {
  const base = isolatedSource(s);
  return {
    listConnections: async () => {
      const real = (await base.listConnections()).map((c) => ({ ...c, sandbox: false }));
      const failed = { ...real[0], id: real[0].id.slice(0, 24) + 'e'.repeat(12), status: 'error' };
      return [real[0], failed]; // the linked one first: the preference must not depend on order
    },
    listAccounts: async () => (await base.listAccounts()).map((a) => ({ ...a, sandbox: false })),
    getBalance: base.getBalance,
    listTransactions: async (id, from) =>
      (await base.listTransactions(id, from)).map((t) => ({ ...t, sandbox: false })),
  };
}

Deno.test({
  name: 'once a real bank is linked, sandbox data is skipped and accounts use the linked connection',
  ignore: !enabled,
  sanitizeOps: false,
  sanitizeResources: false,
  fn: () =>
    withUser(async (userId) => {
      const client = db();
      const sandbox = isolatedSource(suffix());
      const real = realSource(suffix());

      // Sandbox only: synced as before.
      await runSync({ db: client, source: sandbox, userId, trigger: 'manual' });
      const { count: sandboxRows } = await client
        .from('accounts')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('is_sandbox', true);
      assertEquals(sandboxRows, 3);

      // Sandbox and real together: only the real records are written and synced.
      const both: EnduteSource = {
        listConnections: async () => [
          ...(await sandbox.listConnections()),
          ...(await real.listConnections()),
        ],
        listAccounts: async () => [
          ...(await sandbox.listAccounts()),
          ...(await real.listAccounts()),
        ],
        getBalance: async (id) => {
          try {
            return await real.getBalance(id);
          } catch {
            throw new Error('sandbox account was synced after a real bank was linked');
          }
        },
        listTransactions: async (id, from) => {
          try {
            return await real.listTransactions(id, from);
          } catch {
            throw new Error('sandbox account was synced after a real bank was linked');
          }
        },
      };
      const res = await runSync({ db: client, source: both, userId, trigger: 'manual' });
      assertEquals(res.errors, []);
      assertEquals(res.accountsSynced, 3);
      assertEquals(res.transactionsUpserted, 97);

      const { data: conns } = await client
        .from('bank_connections')
        .select('id, status, is_sandbox')
        .eq('user_id', userId);
      const linkedReal = conns!.find((c) => !c.is_sandbox && c.status === 'linked')!;
      assertEquals(conns!.filter((c) => !c.is_sandbox).length, 2);

      const { data: realAccounts } = await client
        .from('accounts')
        .select('connection_id')
        .eq('user_id', userId)
        .eq('is_sandbox', false);
      assertEquals(realAccounts!.length, 3);
      assert(realAccounts!.every((a) => a.connection_id === linkedReal.id));
    }),
});
