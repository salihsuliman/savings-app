/**
 * Endute Connect client (read-only). Shapes follow https://api.endute.com/v1/openapi.json.
 * Every response is validated: if Endute returns something the docs don't describe, the sync
 * stops with an EnduteSchemaError rather than writing guessed data.
 */
import { z } from 'zod';

export const ENDUTE_BASE_URL = 'https://api.endute.com';

const decimal = z.string().regex(/^-?\d{0,15}(?:\.\d{0,4})?$/, 'decimal string');
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD');

export const ConnectionSchema = z.object({
  id: z.string().uuid(),
  institution: z.string(),
  status: z.string(),
  expires_at: z.string().nullable(),
  sandbox: z.boolean(),
});

export const AccountSchema = z.object({
  id: z.string().uuid(),
  institution: z.string(),
  name: z.string(),
  masked_identifier: z.string().nullable(),
  account_type: z.string().nullable(),
  currency: z.string(),
  // Documented as a required string, but Endute sends null for some real accounts
  // (seen 11 Dec 2026). Stored for reference only; nothing depends on it.
  status: z.string().nullable(),
  sandbox: z.boolean(),
  last_synced_at: z.string().nullable(),
  oldest_booking_date: isoDate.nullable(),
  transaction_count: z.number().int(),
  consent_renewal_due: z.string().nullable(),
  available_history_days: z.number().int().nullable(),
});

export const BalanceSchema = z.object({
  account_id: z.string().uuid(),
  balance: decimal.nullable(),
  currency: z.string(),
  fetched_at: z.string().nullable(),
});

export const EnrichmentSchema = z.object({
  merchant_name: z.string().nullable(),
  category: z.string().nullable(),
  brand_domain: z.string().nullable(),
  confidence: z.number().min(0).max(1).nullable(),
  source: z.string().nullable(),
});

export const TransactionSchema = z.object({
  id: z.string().uuid(),
  booking_date: isoDate,
  value_date: isoDate.nullable(),
  amount: z.string().regex(/^-?\d{0,13}(?:\.\d{0,2})?$/, 'amount with at most 2 dp'),
  currency: z.string(),
  description: z.string().nullable(),
  counterparty: z.string().nullable(),
  enrichment: EnrichmentSchema,
  sandbox: z.boolean(),
  upstream_transaction_id: z.string().nullable(),
  merchant_category_code: z.string().nullable(),
  bank_transaction_code: z.string().nullable(),
  proprietary_bank_transaction_code: z.string().nullable(),
  end_to_end_id: z.string().nullable(),
  mandate_id: z.string().nullable(),
  entry_reference: z.string().nullable(),
  pending: z.boolean(),
});

export const TransactionPageSchema = z.object({
  next: z.string().nullable().optional(),
  previous: z.string().nullable().optional(),
  results: z.array(TransactionSchema),
});

export type EnduteConnection = z.infer<typeof ConnectionSchema>;
export type EnduteAccount = z.infer<typeof AccountSchema>;
export type EnduteBalance = z.infer<typeof BalanceSchema>;
export type EnduteTransaction = z.infer<typeof TransactionSchema>;

/** An error response from Endute: { "error": { "code", "message" } }. */
export class EnduteApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(`Endute ${status} ${code}: ${message}`);
    this.name = 'EnduteApiError';
  }
}

/** Endute returned data that doesn't match its documented schema: a plan stop condition. */
export class EnduteSchemaError extends Error {
  constructor(
    readonly endpoint: string,
    readonly issues: string[],
  ) {
    super(`Endute response from ${endpoint} doesn't match the docs: ${issues.slice(0, 5).join('; ')}`);
    this.name = 'EnduteSchemaError';
  }
}

/** What the sync needs from Endute. Implemented by the HTTP client and the fixture client. */
export interface EnduteSource {
  listConnections(): Promise<EnduteConnection[]>;
  listAccounts(): Promise<EnduteAccount[]>;
  getBalance(accountId: string): Promise<EnduteBalance>;
  /** All transactions booked on or after `from` (or all history), plus current pending ones. */
  listTransactions(accountId: string, from: string | null): Promise<EnduteTransaction[]>;
}

type FetchFn = typeof fetch;
type Sleep = (ms: number) => Promise<void>;

export type HttpClientOptions = {
  apiKey: string;
  baseUrl?: string;
  fetchFn?: FetchFn;
  sleep?: Sleep;
  maxRetries?: number;
  /** Safety cap on pages per account (100 rows each). */
  maxPages?: number;
};

function parseWith<T>(schema: z.ZodType<T>, endpoint: string, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new EnduteSchemaError(
      endpoint,
      result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`),
    );
  }
  return result.data;
}

export function createEnduteHttpClient(opts: HttpClientOptions): EnduteSource {
  const baseUrl = (opts.baseUrl ?? ENDUTE_BASE_URL).replace(/\/$/, '');
  const fetchFn = opts.fetchFn ?? fetch;
  const sleep: Sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const maxRetries = opts.maxRetries ?? 2;
  const maxPages = opts.maxPages ?? 200;
  const allowedOrigin = new URL(baseUrl).origin;

  async function getJson(url: string): Promise<unknown> {
    // Only ever send the key to Endute's own origin, even when following a `next` link.
    if (new URL(url).origin !== allowedOrigin) {
      throw new EnduteSchemaError(url, [`pagination link points outside ${allowedOrigin}`]);
    }
    for (let attempt = 0; ; attempt++) {
      const res = await fetchFn(url, {
        headers: { Authorization: `Bearer ${opts.apiKey}`, Accept: 'application/json' },
      });
      if (res.status === 429 && attempt < maxRetries) {
        const retryAfter = Number(res.headers.get('Retry-After') ?? '5');
        await res.body?.cancel();
        await sleep(Math.min(Math.max(retryAfter, 1), 60) * 1000);
        continue;
      }
      if (!res.ok) {
        let code = 'http_error';
        let message = res.statusText;
        try {
          const body = await res.json();
          code = body?.error?.code ?? code;
          message = body?.error?.message ?? message;
        } catch {
          // Non-JSON error body: keep the status text.
        }
        throw new EnduteApiError(res.status, code, message);
      }
      return await res.json();
    }
  }

  const path = (p: string) => `${baseUrl}/v1${p}`;

  return {
    async listConnections() {
      return parseWith(z.array(ConnectionSchema), 'GET /v1/connections', await getJson(path('/connections')));
    },
    async listAccounts() {
      return parseWith(z.array(AccountSchema), 'GET /v1/accounts', await getJson(path('/accounts')));
    },
    async getBalance(accountId) {
      return parseWith(
        BalanceSchema,
        'GET /v1/accounts/{id}/balances',
        await getJson(path(`/accounts/${encodeURIComponent(accountId)}/balances`)),
      );
    },
    async listTransactions(accountId, from) {
      const params = new URLSearchParams({ include_pending: 'true' });
      if (from) params.set('from', from);
      let url: string | null = path(
        `/accounts/${encodeURIComponent(accountId)}/transactions?${params}`,
      );
      const all: EnduteTransaction[] = [];
      for (let page = 0; url; page++) {
        if (page >= maxPages) throw new EnduteSchemaError('transactions', [`more than ${maxPages} pages`]);
        const body: z.infer<typeof TransactionPageSchema> = parseWith(
          TransactionPageSchema,
          'GET /v1/accounts/{id}/transactions',
          await getJson(url),
        );
        all.push(...body.results);
        url = body.next ?? null;
      }
      return all;
    },
  };
}
