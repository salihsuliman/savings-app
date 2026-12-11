/** Pure mapping from Endute records to our rows. No I/O, fully unit-tested. */
import type { EnduteAccount, EnduteTransaction } from './endute.ts';

export type AccountKind = 'current' | 'credit_card' | 'savings' | 'other';
export type TxKind = 'spend' | 'income' | 'transfer' | 'refund';

/** Endute account_type → our kind. Loans, investments and unknown types become hidden 'other'. */
export function mapAccountKind(accountType: string | null): AccountKind {
  switch (accountType) {
    case 'current':
    case 'cash':
      return 'current';
    case 'savings':
      return 'savings';
    case 'credit_card':
      return 'credit_card';
    default:
      return 'other';
  }
}

/** Decimal string → integer minor units (pence), without floating point. "-12.8" → -1280. */
export function toPence(amount: string): number {
  const m = /^(-?)(\d*)(?:\.(\d{0,4}))?$/.exec(amount.trim());
  if (!m) throw new Error(`Not a decimal amount: ${amount}`);
  const [, sign, whole, frac = ''] = m;
  const fracPadded = (frac + '0000').slice(0, 4);
  // Round half away from zero at 2 dp (balances may carry 4 dp).
  const units = Number(whole || '0') * 10000 + Number(fracPadded);
  const pence = Math.floor((units + 50) / 100);
  return sign === '-' && pence !== 0 ? -pence : pence;
}

/** Integer pence → "-12.80". */
export function fromPence(pence: number): string {
  const sign = pence < 0 ? '-' : '';
  const abs = Math.abs(pence);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Lowercased, punctuation-free key used for refund matching. Merchant rules use the SQL twin,
 * public.merchant_key(): change both together.
 */
export function merchantKey(t: {
  merchant_name: string | null;
  counterparty: string | null;
  description: string | null;
}): string | null {
  const source = t.merchant_name ?? t.counterparty ?? t.description;
  if (!source) return null;
  const key = source
    .toLowerCase()
    .replace(/\*.*$/, '') // "PAYPAL *SPOTIFY" style suffixes vary per purchase
    .replace(/[^a-z0-9& ]+/g, ' ')
    .replace(/\b(ltd|limited|plc|uk|gb|london|www|com|co)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return key.length > 0 ? key : null;
}

export type AccountRow = {
  endute_account_id: string;
  institution: string;
  name: string;
  kind: AccountKind;
  currency: string;
  endute_status: string | null;
  masked_identifier: string | null;
  consent_renewal_due: string | null;
  oldest_booking_date: string | null;
  available_history_days: number | null;
  is_sandbox: boolean;
  last_synced_at: string | null;
};

export function toAccountRow(a: EnduteAccount): AccountRow {
  return {
    endute_account_id: a.id,
    institution: a.institution,
    name: a.name,
    kind: mapAccountKind(a.account_type),
    currency: a.currency,
    endute_status: a.status,
    masked_identifier: a.masked_identifier,
    consent_renewal_due: a.consent_renewal_due,
    oldest_booking_date: a.oldest_booking_date,
    available_history_days: a.available_history_days,
    is_sandbox: a.sandbox,
    last_synced_at: a.last_synced_at,
  };
}

/** A transaction ready to classify and write. Amounts are pence; `amount` is normalised. */
export type TxCandidate = {
  /** Our row id when it already exists in the database. */
  id?: string;
  endute_transaction_id: string;
  account_id: string;
  account_kind: AccountKind;
  booking_date: string;
  amount_pence: number;
  description: string | null;
  counterparty: string | null;
  merchant_name: string | null;
  is_pending: boolean;
  kind?: TxKind;
};

export type TransactionRow = {
  endute_transaction_id: string;
  booking_date: string;
  value_date: string | null;
  amount: string;
  raw_amount: string;
  currency: string;
  description: string | null;
  counterparty: string | null;
  merchant_name: string | null;
  endute_category: string | null;
  brand_domain: string | null;
  mcc: string | null;
  is_pending: boolean;
  kind: TxKind;
  upstream_transaction_id: string | null;
  bank_transaction_code: string | null;
  enrichment_confidence: number | null;
  is_sandbox: boolean;
  raw: EnduteTransaction;
};

/** amount_sign fixes banks that report card purchases as positive (set per account by hand). */
export function toCandidate(
  t: EnduteTransaction,
  account: { id: string; kind: AccountKind; amount_sign: number },
): TxCandidate {
  return {
    endute_transaction_id: t.id,
    account_id: account.id,
    account_kind: account.kind,
    booking_date: t.booking_date,
    amount_pence: toPence(t.amount) * account.amount_sign,
    description: t.description,
    counterparty: t.counterparty,
    merchant_name: t.enrichment.merchant_name,
    is_pending: t.pending,
  };
}

export function toTransactionRow(
  t: EnduteTransaction,
  amountSign: number,
  kind: TxKind,
): TransactionRow {
  const raw = toPence(t.amount);
  return {
    endute_transaction_id: t.id,
    booking_date: t.booking_date,
    value_date: t.value_date,
    amount: fromPence(raw * amountSign),
    raw_amount: fromPence(raw),
    currency: t.currency,
    description: t.description,
    counterparty: t.counterparty,
    merchant_name: t.enrichment.merchant_name,
    endute_category: t.enrichment.category,
    brand_domain: t.enrichment.brand_domain,
    mcc: t.merchant_category_code,
    is_pending: t.pending,
    kind,
    upstream_transaction_id: t.upstream_transaction_id,
    bank_transaction_code: t.bank_transaction_code,
    enrichment_confidence: t.enrichment.confidence,
    is_sandbox: t.sandbox,
    raw: t,
  };
}
