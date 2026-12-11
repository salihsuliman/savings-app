import { assertEquals, assertRejects } from '@std/assert';

import { createEnduteHttpClient, EnduteApiError, EnduteSchemaError } from './endute.ts';
import { createFixtureSource } from './fixtures.ts';

// Test-only key in Endute's documented shape; not a real key.
const KEY = 'edk_testtest_' + 'x'.repeat(43);
const ACC = '32a6c358-4385-5e4d-b0d5-ee65203a927f';

function txn(id: string, pending = false) {
  return {
    id,
    booking_date: '2026-12-01',
    value_date: null,
    amount: '-1.00',
    currency: 'GBP',
    description: 'X',
    counterparty: null,
    enrichment: { merchant_name: null, category: null, brand_domain: null, confidence: null, source: null },
    sandbox: true,
    upstream_transaction_id: null,
    merchant_category_code: null,
    bank_transaction_code: null,
    proprietary_bank_transaction_code: null,
    end_to_end_id: null,
    mandate_id: null,
    entry_reference: null,
    pending,
  };
}

type Call = { url: string; auth: string | null };

function fakeFetch(routes: (url: URL, n: number) => Response) {
  const calls: Call[] = [];
  const fn = ((input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), auth: new Headers(init?.headers).get('Authorization') });
    return Promise.resolve(routes(url, calls.length));
  }) as typeof fetch;
  return { fn, calls };
}

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

Deno.test('follows next links and sends the bearer key', async () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const { fn, calls } = fakeFetch((url) => {
    if (url.searchParams.get('cursor') === 'p2') return ok({ next: null, previous: null, results: [txn(id(3))] });
    return ok({
      next: `https://api.endute.com/v1/accounts/${ACC}/transactions?cursor=p2`,
      previous: null,
      results: [txn(id(1), true), txn(id(2))],
    });
  });
  const client = createEnduteHttpClient({ apiKey: KEY, fetchFn: fn });
  const rows = await client.listTransactions(ACC, '2026-11-26');
  assertEquals(rows.map((r) => r.id), [id(1), id(2), id(3)]);
  assertEquals(calls.length, 2);
  assertEquals(calls.every((c) => c.auth === `Bearer ${KEY}`), true);
  const first = new URL(calls[0].url);
  assertEquals(first.pathname, `/v1/accounts/${ACC}/transactions`);
  assertEquals(first.searchParams.get('include_pending'), 'true');
  assertEquals(first.searchParams.get('from'), '2026-11-26');
});

Deno.test('never sends the key to a next link on another origin', async () => {
  const { fn, calls } = fakeFetch(() =>
    ok({ next: 'https://evil.example/v1/steal', previous: null, results: [] }),
  );
  const client = createEnduteHttpClient({ apiKey: KEY, fetchFn: fn });
  await assertRejects(() => client.listTransactions(ACC, null), EnduteSchemaError);
  assertEquals(calls.length, 1);
});

Deno.test('waits for Retry-After on 429, then succeeds', async () => {
  const waits: number[] = [];
  const { fn, calls } = fakeFetch((_url, n) =>
    n === 1
      ? new Response('{"error":{"code":"throttled","message":"slow down"}}', {
          status: 429,
          headers: { 'Retry-After': '7' },
        })
      : ok([]),
  );
  const client = createEnduteHttpClient({
    apiKey: KEY,
    fetchFn: fn,
    sleep: (ms) => {
      waits.push(ms);
      return Promise.resolve();
    },
  });
  assertEquals(await client.listConnections(), []);
  assertEquals(calls.length, 2);
  assertEquals(waits, [7000]);
});

Deno.test('gives up after repeated 429s with the error code', async () => {
  const { fn } = fakeFetch(
    () => new Response('{"error":{"code":"throttled","message":"slow down"}}', { status: 429 }),
  );
  const client = createEnduteHttpClient({ apiKey: KEY, fetchFn: fn, sleep: () => Promise.resolve() });
  const err = await assertRejects(() => client.listAccounts(), EnduteApiError);
  assertEquals(err.status, 429);
  assertEquals(err.code, 'throttled');
});

Deno.test('reads the error envelope, and the message never contains the key', async () => {
  const { fn } = fakeFetch(
    () => new Response('{"error":{"code":"invalid_api_key","message":"Key revoked"}}', { status: 401 }),
  );
  const client = createEnduteHttpClient({ apiKey: KEY, fetchFn: fn });
  const err = await assertRejects(() => client.listConnections(), EnduteApiError);
  assertEquals(err.code, 'invalid_api_key');
  assertEquals(err.message.includes(KEY), false);
});

Deno.test('an undocumented response shape stops with EnduteSchemaError', async () => {
  const { fn } = fakeFetch(() => ok([{ id: 'not-a-uuid', institution: 'X' }]));
  const client = createEnduteHttpClient({ apiKey: KEY, fetchFn: fn });
  await assertRejects(() => client.listAccounts(), EnduteSchemaError);
});

Deno.test('an amount with more than 2 decimal places is rejected', async () => {
  const bad = { ...txn('00000000-0000-4000-8000-000000000009'), amount: '-1.005' };
  const { fn } = fakeFetch(() => ok({ next: null, previous: null, results: [bad] }));
  const client = createEnduteHttpClient({ apiKey: KEY, fetchFn: fn });
  await assertRejects(() => client.listTransactions(ACC, null), EnduteSchemaError);
});

Deno.test('fixtures load through the same schemas, across pages', async () => {
  const source = createFixtureSource();
  const accounts = await source.listAccounts();
  assertEquals(accounts.length, 3);
  assertEquals(accounts.every((a) => a.sandbox), true);
  const card = accounts.find((a) => a.account_type === 'credit_card')!;
  const all = await source.listTransactions(card.id, null);
  assertEquals(all.length, card.transaction_count);
  const pending = all.filter((t) => t.pending).length;
  const recent = await source.listTransactions(card.id, '2026-12-01');
  assertEquals(recent.filter((t) => t.pending).length, pending); // pending always returned
  assertEquals(recent.every((t) => t.pending || t.booking_date >= '2026-12-01'), true);
});

Deno.test('an account with a null status is accepted (Endute sends this for real accounts)', async () => {
  const account = {
    id: '00000000-0000-4000-8000-0000000000aa',
    institution: 'Test Bank',
    name: 'Current',
    masked_identifier: null,
    account_type: 'current',
    currency: 'GBP',
    status: null,
    sandbox: true,
    last_synced_at: null,
    oldest_booking_date: null,
    transaction_count: 0,
    consent_renewal_due: null,
    available_history_days: null,
  };
  const { fn } = fakeFetch(() => ok([account]));
  const client = createEnduteHttpClient({ apiKey: KEY, fetchFn: fn });
  const [parsed] = await client.listAccounts();
  assertEquals(parsed.status, null);
});
