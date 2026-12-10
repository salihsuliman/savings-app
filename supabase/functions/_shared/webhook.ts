/**
 * Endute webhook verification. Docs: signature header is "v1=" + lowercase hex
 * HMAC-SHA256 of "{timestamp}.{raw body}" keyed with the endpoint secret (whsec_…).
 * Compare in constant time; reject timestamps more than 300 seconds old.
 */
import { z } from 'zod';

import { constantTimeEqual } from './secrets.ts';

export const TOLERANCE_SECONDS = 300;

export const WebhookEventSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  created_at: z.string(),
  api_version: z.string().optional(),
  data: z.record(z.string(), z.unknown()).default({}),
});
export type WebhookEvent = z.infer<typeof WebhookEventSchema>;

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: 'missing_headers' | 'stale_timestamp' | 'bad_signature' };

const encoder = new TextEncoder();

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function signPayload(secret: string, timestamp: string, rawBody: string) {
  return `v1=${await hmacHex(secret, `${timestamp}.${rawBody}`)}`;
}

export async function verifyWebhook(opts: {
  secret: string;
  rawBody: string;
  timestamp: string | null;
  signature: string | null;
  nowSeconds?: number;
}): Promise<VerifyResult> {
  const { secret, rawBody, timestamp, signature } = opts;
  if (!timestamp || !signature) return { ok: false, reason: 'missing_headers' };
  const ts = Number(timestamp);
  const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > TOLERANCE_SECONDS) {
    return { ok: false, reason: 'stale_timestamp' };
  }
  const expected = await signPayload(secret, timestamp, rawBody);
  // A header may carry several space-separated signatures during secret rotation.
  const candidates = signature.split(/[\s,]+/).filter(Boolean);
  return candidates.some((c) => constantTimeEqual(c, expected))
    ? { ok: true }
    : { ok: false, reason: 'bad_signature' };
}

/** Endute account ids a webhook event wants refreshed; null = refresh everything. */
export function accountsToSync(event: WebhookEvent): string[] | null | 'none' {
  switch (event.type) {
    case 'account.transactions.available':
    case 'account.pending_transactions.available':
    case 'account.balance.updated': {
      const id = event.data.account_id;
      return typeof id === 'string' ? [id] : null;
    }
    case 'connection.status.changed': {
      const ids = event.data.account_ids;
      return Array.isArray(ids) && ids.every((i) => typeof i === 'string') ? (ids as string[]) : null;
    }
    default:
      return 'none'; // webhook.verify, webhook.test and unknown types: record only
  }
}
