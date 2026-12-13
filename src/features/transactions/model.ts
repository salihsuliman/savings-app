/** Transaction shapes and pure helpers used by the feed, Home and the Transaction sheet. */
import { sumPence, toPence } from '@/lib/format';

export type TxKind = 'spend' | 'income' | 'transfer' | 'refund';
export type CategorySource = 'ai' | 'rule' | 'manual' | 'none';

/** Columns selected for every transaction list. Keep in sync with FeedRow below. */
export const FEED_SELECT =
  'id, booking_date, amount, currency, kind, is_pending, merchant_name, description, counterparty, brand_domain, category_source, hidden, display_name, account:accounts(id, name, institution, kind), pocket:pockets(id, name, emoji, color, kind, in_total)';

export type FeedRow = {
  id: string;
  booking_date: string;
  amount: number;
  currency: string;
  kind: TxKind;
  is_pending: boolean;
  merchant_name: string | null;
  description: string | null;
  counterparty: string | null;
  brand_domain: string | null;
  category_source: CategorySource;
  /** Left out of every list and total. */
  hidden: boolean;
  /** The user's own name for it. */
  display_name: string | null;
  account: { id: string; name: string; institution: string; kind: string } | null;
  pocket: {
    id: string;
    name: string;
    emoji: string | null;
    color: string | null;
    kind: 'spending' | 'savings';
    in_total: boolean;
  } | null;
};

/** The name to show: the user's own, else Endute's cleaned merchant name, counterparty, raw text. */
export function displayName(
  t: Pick<FeedRow, 'merchant_name' | 'counterparty' | 'description'> & {
    display_name?: string | null;
  },
) {
  return t.display_name ?? bankDisplayName(t);
}

/** The bank's name for it, whatever the user calls it. */
export function bankDisplayName(
  t: Pick<FeedRow, 'merchant_name' | 'counterparty' | 'description'>,
) {
  return tidy(t.merchant_name ?? t.counterparty ?? t.description ?? 'Unknown');
}

/** Bank descriptions are often SHOUTING; make them readable without touching mixed case. */
export function tidy(text: string): string {
  const trimmed = text.replace(/\s+/g, ' ').trim();
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  return trimmed
    .toLowerCase()
    .replace(/(^|[\s\-/&(])([a-z])/g, (_, p, c: string) => p + c.toUpperCase());
}

export const kindLabel: Record<TxKind, string> = {
  spend: 'Spending',
  income: 'Money in',
  transfer: 'Transfer',
  refund: 'Refund',
};

export const sourceLabel: Record<CategorySource, string> = {
  ai: 'Sorted by AI',
  rule: 'Your rule',
  manual: 'You chose this',
  none: 'Not sorted yet',
};

export type FeedItem =
  | { type: 'day'; key: string; day: string; spentPence: number; inPence: number }
  | { type: 'tx'; key: string; tx: FeedRow };

/**
 * Whether a transaction is part of "You spent". Its pocket decides; with no pocket, only plain
 * spending counts. Matches spending_total() in the database.
 */
export function countsAsSpent(tx: Pick<FeedRow, 'kind' | 'pocket'>): boolean {
  return tx.pocket ? tx.pocket.kind === 'spending' && tx.pocket.in_total : tx.kind === 'spend';
}

/**
 * Rows (newest first) → day headers followed by that day's rows. Each header carries the
 * day's spending (as a positive number) and money in (income and refunds in no pocket). Inside
 * a pocket, pass `() => true`: everything there counts.
 */
export function groupByDay(
  rows: FeedRow[],
  counts: (tx: FeedRow) => boolean = countsAsSpent,
): FeedItem[] {
  const items: FeedItem[] = [];
  let current: Extract<FeedItem, { type: 'day' }> | null = null;
  for (const tx of rows) {
    if (!current || current.day !== tx.booking_date) {
      current = {
        type: 'day',
        key: `day-${tx.booking_date}`,
        day: tx.booking_date,
        spentPence: 0,
        inPence: 0,
      };
      items.push(current);
    }
    const pence = toPence(tx.amount);
    if (counts(tx)) current.spentPence += -pence;
    else if (!tx.pocket && (tx.kind === 'income' || tx.kind === 'refund') && pence > 0)
      current.inPence += pence;
    items.push({ type: 'tx', key: tx.id, tx });
  }
  return items;
}

/** Total spent across spend rows, as a positive number of pence. */
export function totalSpentPence(rows: Pick<FeedRow, 'kind' | 'amount'>[]) {
  return -sumPence(rows.filter((r) => r.kind === 'spend').map((r) => r.amount));
}

/**
 * Text typed into search, made safe for a PostgREST `or=(...ilike...)` filter: characters
 * with meaning there (commas, brackets, wildcards, quotes, backslashes) become spaces.
 * Returns null when nothing searchable is left.
 */
export function searchPattern(input: string): string | null {
  const cleaned = input
    .replace(/[,()%*_\\"':.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return cleaned.length >= 2 ? `%${cleaned}%` : null;
}

export function searchFilter(input: string): string | null {
  const p = searchPattern(input);
  if (!p) return null;
  return ['display_name', 'merchant_name', 'description', 'counterparty']
    .map((c) => `${c}.ilike.${p}`)
    .join(',');
}
