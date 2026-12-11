/**
 * The sync engine: Endute → Postgres. Shared by the manual, cron and webhook entry points.
 *
 * Steps: connections → accounts → per account: balance, then transactions from the last booked
 * date minus 5 days (all history on first sync), classified and upserted on Endute's id.
 * One sync_runs row records the outcome. Errors never include key values.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import { classifyTransactions, type OwnAccount } from './classify.ts';
import {
  EnduteApiError,
  EnduteSchemaError,
  type EnduteSource,
  type EnduteTransaction,
} from './endute.ts';
import {
  type AccountKind,
  toAccountRow,
  toCandidate,
  toPence,
  toTransactionRow,
  fromPence,
  type TxCandidate,
} from './normalise.ts';

export type SyncTrigger = 'cron' | 'webhook' | 'manual';
export type SyncStatus = 'succeeded' | 'partial' | 'failed' | 'not_configured';

export type SyncResult = {
  runId: string | null;
  status: SyncStatus;
  accountsSynced: number;
  transactionsUpserted: number;
  errors: string[];
  /** Set when Endute's data contradicts its docs: a plan stop condition. */
  schemaMismatch: boolean;
};

export const OVERLAP_DAYS = 5;
/** Existing rows this far either side of new rows are re-checked for transfer pairs. */
const PAIR_LOOKBACK_DAYS = 4;
/** How far back to look for the purchase a refund belongs to (matches classify.ts). */
const REFUND_LOOKBACK_DAYS = 90;

type ExistingRow = {
  id: string;
  endute_transaction_id: string;
  account_id: string;
  booking_date: string;
  amount: number | string;
  description: string | null;
  counterparty: string | null;
  merchant_name: string | null;
  is_pending: boolean;
  kind: TxCandidate['kind'];
};

type DB = SupabaseClient;
type AccountRecord = {
  id: string;
  endute_account_id: string;
  name: string;
  institution: string;
  kind: AccountKind;
  amount_sign: number;
};

function describe(e: unknown): string {
  if (e instanceof EnduteApiError) return `endute_${e.code} (${e.status})`;
  if (e instanceof EnduteSchemaError) return e.message;
  if (e instanceof Error) return e.message;
  return String(e);
}

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function check<T>(
  p: PromiseLike<{ data: T; error: { message: string } | null }>,
): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(`database: ${error.message}`);
  return data;
}

export async function recordNotConfigured(db: DB, userId: string, trigger: SyncTrigger) {
  const now = new Date().toISOString();
  await check(
    db.from('sync_runs').insert({
      user_id: userId,
      trigger,
      status: 'not_configured',
      started_at: now,
      finished_at: now,
      error: 'ENDUTE_API_KEY is not set',
    }),
  );
}

export async function runSync(opts: {
  db: DB;
  source: EnduteSource;
  userId: string;
  trigger: SyncTrigger;
  /** Limit to these Endute account ids (webhooks). Connections and accounts still refresh. */
  onlyEnduteAccountIds?: string[];
}): Promise<SyncResult> {
  const { db, source, userId, trigger } = opts;
  const errors: string[] = [];
  let schemaMismatch = false;
  let accountsSynced = 0;
  let transactionsUpserted = 0;

  const run = await check(
    db
      .from('sync_runs')
      .insert({ user_id: userId, trigger, status: 'running' })
      .select('id')
      .single(),
  );
  const runId = (run as { id: string }).id;

  const fail = (e: unknown) => {
    if (e instanceof EnduteSchemaError) schemaMismatch = true;
    errors.push(describe(e));
  };

  try {
    // 1. Connections and accounts from Endute. Once any real bank is linked, sandbox
    // records (marked sandbox: true by Endute) are ignored, because Endute's portal
    // offers no documented way to remove the sandbox bank.
    const allConnections = await source.listConnections();
    const allAccounts = await source.listAccounts();
    const hasReal = allConnections.some((c) => !c.sandbox) || allAccounts.some((a) => !a.sandbox);
    const connections = hasReal ? allConnections.filter((c) => !c.sandbox) : allConnections;
    const enduteAccounts = hasReal ? allAccounts.filter((a) => !a.sandbox) : allAccounts;
    const connectionRows = connections.map((c) => ({
      user_id: userId,
      endute_connection_id: c.id,
      institution: c.institution,
      status: c.status,
      expires_at: c.expires_at,
      is_sandbox: c.sandbox,
      last_checked_at: new Date().toISOString(),
    }));
    const savedConnections = connectionRows.length
      ? ((await check(
          db
            .from('bank_connections')
            .upsert(connectionRows, { onConflict: 'endute_connection_id' })
            .select('id, endute_connection_id'),
        )) as { id: string; endute_connection_id: string }[])
      : [];

    // 2. Accounts. Only Endute-owned columns are written, so the user's amount_sign,
    // is_hidden and sort_order survive. Endute doesn't say which connection an account
    // belongs to; with one connection per institution we match on institution name.
    // Several connections can share an institution (e.g. a failed first attempt in
    // 'error' plus a working one): prefer the linked connection.
    const connByInstitution = new Map<string, string | null>();
    for (const c of [...connections].sort(
      (a, b) => Number(a.status === 'linked') - Number(b.status === 'linked'),
    )) {
      connByInstitution.set(
        c.institution,
        savedConnections.find((s) => s.endute_connection_id === c.id)?.id ?? null,
      );
    }
    const accountRows = enduteAccounts.map((a) => ({
      user_id: userId,
      connection_id: connByInstitution.get(a.institution) ?? null,
      ...toAccountRow(a),
    }));
    if (accountRows.length) {
      const runStart = new Date(Date.now() - 1000).toISOString();
      await check(db.from('accounts').upsert(accountRows, { onConflict: 'endute_account_id' }));
      // Loans, investments and unknown types start hidden, once; the user can unhide them.
      await check(
        db
          .from('accounts')
          .update({ is_hidden: true })
          .eq('user_id', userId)
          .eq('kind', 'other')
          .gte('created_at', runStart),
      );
    }
    const stored = (await check(
      db
        .from('accounts')
        .select('id, endute_account_id, name, institution, kind, amount_sign, is_sandbox')
        .eq('user_id', userId),
    )) as (AccountRecord & { is_sandbox: boolean })[];
    const accounts = hasReal ? stored.filter((a) => !a.is_sandbox) : stored;
    const own: OwnAccount[] = accounts.map((a) => ({
      id: a.id,
      name: a.name,
      institution: a.institution,
    }));

    // Earliest consent renewal per connection, for the reconsent banner.
    for (const conn of savedConnections) {
      const institution = connections.find((c) => c.id === conn.endute_connection_id)?.institution;
      const due = enduteAccounts
        .filter((a) => a.institution === institution && a.consent_renewal_due)
        .map((a) => a.consent_renewal_due as string)
        .sort()[0];
      await check(
        db
          .from('bank_connections')
          .update({ consent_renewal_due: due ?? null })
          .eq('id', conn.id),
      );
    }

    // 3. Per account: balance, then transactions.
    const targets = accounts.filter(
      (a) =>
        a.kind !== 'other' &&
        (!opts.onlyEnduteAccountIds || opts.onlyEnduteAccountIds.includes(a.endute_account_id)),
    );
    for (const account of targets) {
      try {
        const balance = await source.getBalance(account.endute_account_id);
        await check(
          db
            .from('accounts')
            .update({
              balance: balance.balance === null ? null : fromPence(toPence(balance.balance)),
              balance_fetched_at: balance.fetched_at,
            })
            .eq('id', account.id),
        );

        const last = (await check(
          db
            .from('transactions')
            .select('booking_date')
            .eq('account_id', account.id)
            .eq('is_pending', false)
            .order('booking_date', { ascending: false })
            .limit(1),
        )) as { booking_date: string }[];
        const from = last[0] ? shiftDate(last[0].booking_date, -OVERLAP_DAYS) : null;
        const fetched = await source.listTransactions(account.endute_account_id, from);
        transactionsUpserted += await writeTransactions(
          db,
          userId,
          account,
          fetched,
          own,
          accounts,
        );
        accountsSynced++;
      } catch (e) {
        fail(e);
        if (e instanceof EnduteSchemaError) break; // stop: don't keep writing on a broken contract
      }
    }
  } catch (e) {
    fail(e);
  }

  const status: SyncStatus =
    errors.length === 0 ? 'succeeded' : accountsSynced > 0 ? 'partial' : 'failed';
  await check(
    db
      .from('sync_runs')
      .update({
        status,
        finished_at: new Date().toISOString(),
        accounts_synced: accountsSynced,
        transactions_upserted: transactionsUpserted,
        error: errors.length ? errors.join(' | ').slice(0, 2000) : null,
      })
      .eq('id', runId),
  );

  return { runId, status, accountsSynced, transactionsUpserted, errors, schemaMismatch };
}

async function writeTransactions(
  db: DB,
  userId: string,
  account: AccountRecord,
  fetched: EnduteTransaction[],
  own: OwnAccount[],
  accounts: AccountRecord[],
): Promise<number> {
  // Endute may list the same id twice across pages if rows shift mid-walk; keep the last.
  const byId = new Map(fetched.map((t) => [t.id, t]));
  const incoming = [...byId.values()];

  const candidates = incoming.map((t) => toCandidate(t, account));

  // Existing rows that can affect the new rows' kinds:
  //  - any account, near the new rows: transfer pairs that span two syncs;
  //  - this account's purchases in the 90 days before: refunds of earlier purchases.
  let existing: TxCandidate[] = [];
  const booked = candidates
    .filter((c) => !c.is_pending)
    .map((c) => c.booking_date)
    .sort();
  if (booked.length) {
    const lo = shiftDate(booked[0], -PAIR_LOOKBACK_DAYS);
    const hi = shiftDate(booked[booked.length - 1], PAIR_LOOKBACK_DAYS);
    const cols =
      'id, endute_transaction_id, account_id, booking_date, amount, description, counterparty, merchant_name, is_pending, kind';
    const near = (await check(
      db
        .from('transactions')
        .select(cols)
        .eq('user_id', userId)
        .gte('booking_date', lo)
        .lte('booking_date', hi),
    )) as ExistingRow[];
    const earlierPurchases = (await check(
      db
        .from('transactions')
        .select(cols)
        .eq('account_id', account.id)
        .lt('amount', 0)
        .gte('booking_date', shiftDate(booked[0], -REFUND_LOOKBACK_DAYS))
        .lt('booking_date', lo),
    )) as ExistingRow[];
    const rows = [...new Map([...near, ...earlierPurchases].map((r) => [r.id, r])).values()];
    const kindOf = new Map(accounts.map((a) => [a.id, a.kind]));
    existing = rows
      .filter((r) => !byId.has(r.endute_transaction_id))
      .map((r) => ({
        id: r.id,
        endute_transaction_id: r.endute_transaction_id,
        account_id: r.account_id,
        account_kind: kindOf.get(r.account_id) ?? 'current',
        booking_date: r.booking_date,
        amount_pence: toPence(String(r.amount)),
        description: r.description,
        counterparty: r.counterparty,
        merchant_name: r.merchant_name,
        is_pending: r.is_pending,
        kind: r.kind,
      }));
  }

  const kinds = classifyTransactions([...candidates, ...existing], own);

  const rows = incoming.map((t) =>
    toTransactionRow(t, account.amount_sign, kinds.get(t.id) ?? 'spend'),
  );
  const written = (await check(
    db.rpc('upsert_endute_transactions', {
      p_user_id: userId,
      p_account_id: account.id,
      p_rows: rows,
      p_replace_pending: true,
    }),
  )) as number;

  // Existing rows that a new row completes a transfer pair with. Only ever promote to
  // 'transfer': an existing row's other evidence may sit outside the window we loaded.
  const changes = existing
    .filter(
      (e) => e.id && e.kind !== 'transfer' && kinds.get(e.endute_transaction_id) === 'transfer',
    )
    .map((e) => ({ id: e.id, kind: kinds.get(e.endute_transaction_id) }));
  if (changes.length) {
    await check(db.rpc('set_transaction_kinds', { p_user_id: userId, p_changes: changes }));
  }
  return written;
}
