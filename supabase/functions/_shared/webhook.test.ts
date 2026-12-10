import { assertEquals } from '@std/assert';

import { accountsToSync, signPayload, verifyWebhook, WebhookEventSchema } from './webhook.ts';

// Test-only secret, not a real Endute secret.
const SECRET = 'whsec_test_only_not_a_real_secret';
const BODY = JSON.stringify({
  id: 'evt_1',
  type: 'account.transactions.available',
  created_at: '2026-12-10T08:00:00Z',
  api_version: 'v1',
  data: { account_id: 'acc-1', fetched_at: '2026-12-10T08:00:00Z', new_count: 3 },
});
const NOW = 1_800_000_000;

Deno.test('a correctly signed, fresh delivery verifies', async () => {
  const ts = String(NOW - 10);
  const signature = await signPayload(SECRET, ts, BODY);
  assertEquals(signature.startsWith('v1='), true);
  assertEquals(signature.length, 3 + 64);
  assertEquals(
    await verifyWebhook({ secret: SECRET, rawBody: BODY, timestamp: ts, signature, nowSeconds: NOW }),
    { ok: true },
  );
});

Deno.test('signature is v1= + hex HMAC-SHA256 of "{timestamp}.{body}"', async () => {
  // Recompute independently with WebCrypto to pin the documented message format.
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const raw = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`123.${BODY}`)),
  );
  const hex = Array.from(raw, (b) => b.toString(16).padStart(2, '0')).join('');
  assertEquals(await signPayload(SECRET, '123', BODY), `v1=${hex}`);
});

Deno.test('a tampered body fails', async () => {
  const ts = String(NOW);
  const signature = await signPayload(SECRET, ts, BODY);
  assertEquals(
    await verifyWebhook({
      secret: SECRET,
      rawBody: BODY.replace('"new_count":3', '"new_count":4'),
      timestamp: ts,
      signature,
      nowSeconds: NOW,
    }),
    { ok: false, reason: 'bad_signature' },
  );
});

Deno.test('the wrong secret fails', async () => {
  const ts = String(NOW);
  const signature = await signPayload('whsec_other_test_secret', ts, BODY);
  assertEquals(
    await verifyWebhook({ secret: SECRET, rawBody: BODY, timestamp: ts, signature, nowSeconds: NOW }),
    { ok: false, reason: 'bad_signature' },
  );
});

Deno.test('a timestamp older than 300 seconds fails, even with a valid signature', async () => {
  const ts = String(NOW - 301);
  const signature = await signPayload(SECRET, ts, BODY);
  assertEquals(
    await verifyWebhook({ secret: SECRET, rawBody: BODY, timestamp: ts, signature, nowSeconds: NOW }),
    { ok: false, reason: 'stale_timestamp' },
  );
});

Deno.test('a signature for a different timestamp fails (replay with new header)', async () => {
  const signature = await signPayload(SECRET, String(NOW - 1000), BODY);
  assertEquals(
    await verifyWebhook({ secret: SECRET, rawBody: BODY, timestamp: String(NOW), signature, nowSeconds: NOW }),
    { ok: false, reason: 'bad_signature' },
  );
});

Deno.test('missing headers fail', async () => {
  assertEquals(
    await verifyWebhook({ secret: SECRET, rawBody: BODY, timestamp: null, signature: 'v1=x', nowSeconds: NOW }),
    { ok: false, reason: 'missing_headers' },
  );
  assertEquals(
    await verifyWebhook({ secret: SECRET, rawBody: BODY, timestamp: String(NOW), signature: null, nowSeconds: NOW }),
    { ok: false, reason: 'missing_headers' },
  );
});

Deno.test('one valid signature among several is accepted (secret rotation)', async () => {
  const ts = String(NOW);
  const good = await signPayload(SECRET, ts, BODY);
  assertEquals(
    await verifyWebhook({
      secret: SECRET,
      rawBody: BODY,
      timestamp: ts,
      signature: `v1=${'0'.repeat(64)} ${good}`,
      nowSeconds: NOW,
    }),
    { ok: true },
  );
});

Deno.test('accountsToSync picks the right accounts per event type', () => {
  const ev = (type: string, data: Record<string, unknown>) =>
    WebhookEventSchema.parse({ id: 'e', type, created_at: 'x', data });
  assertEquals(accountsToSync(ev('account.transactions.available', { account_id: 'a1' })), ['a1']);
  assertEquals(accountsToSync(ev('account.pending_transactions.available', { account_id: 'a2' })), ['a2']);
  assertEquals(accountsToSync(ev('account.balance.updated', { account_id: 'a3' })), ['a3']);
  assertEquals(
    accountsToSync(ev('connection.status.changed', { connection_id: 'c', status: 'expired', account_ids: ['a1', 'a2'] })),
    ['a1', 'a2'],
  );
  assertEquals(accountsToSync(ev('account.transactions.available', {})), null);
  assertEquals(accountsToSync(ev('webhook.verify', { code: '123' })), 'none');
  assertEquals(accountsToSync(ev('webhook.test', {})), 'none');
  assertEquals(accountsToSync(ev('something.new', {})), 'none');
});
