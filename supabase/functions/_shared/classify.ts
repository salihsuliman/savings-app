/**
 * Classify each transaction as spend, income, transfer or refund, without AI.
 *
 * Order (first match wins):
 *  1. Own-account pairs: money out of one account and the same amount into another of the
 *     user's accounts within 3 days → both are transfers. Covers card repayments, savings moves
 *     and Monzo pot moves where both sides are visible.
 *  2. One-sided transfer patterns, for when only one side is synced:
 *     - money into a credit card account (a repayment), unless it's a merchant refund;
 *     - card repayments out of a current account ("AMEX", "AMERICAN EXPRESS", "CREDIT CARD PAYMENT");
 *     - Monzo pot moves ("TO POT", "SAVINGS POT", "POT TRANSFER");
 *     - counterparty/description naming one of the user's own accounts.
 *  3. Money in that matches an earlier purchase from the same merchant on the same account
 *     within 90 days, for no more than that purchase → refund.
 *  4. Other money in → income. Other money out → spend.
 */
import { merchantKey, type TxCandidate, type TxKind } from './normalise.ts';

const PAIR_WINDOW_DAYS = 3;
const REFUND_WINDOW_DAYS = 90;

// Card repayments as they appear on the paying current account. Deliberately not
// "card payment to", which some banks use for ordinary debit card purchases.
const CARD_REPAYMENT = /\b(amex|american express|credit ?card (payment|repayment)|barclaycard|mbna)\b/i;
// Monzo pot moves. Narrow on purpose: a bare "pot" would catch merchants like "Pot Noodle".
const POT_MOVE = /\b(to|from) pot\b|\bpot (transfer|withdrawal|deposit)\b|\b(monzo|savings) pot\b/i;
const SAVINGS_MOVE = /\b(to|from) (savings?|saver|isa)\b/i;

function dayNumber(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

export type OwnAccount = { id: string; name: string; institution: string };

export function classifyTransactions(
  rows: TxCandidate[],
  ownAccounts: OwnAccount[],
): Map<string, TxKind> {
  const kinds = new Map<string, TxKind>();
  const key = (r: TxCandidate) => r.endute_transaction_id;

  // 1. Own-account pairs. Booked rows only; pending rows can't anchor a pair.
  const outs = rows
    .filter((r) => r.amount_pence < 0 && !r.is_pending)
    .sort((a, b) => a.booking_date.localeCompare(b.booking_date));
  const ins = rows.filter((r) => r.amount_pence > 0 && !r.is_pending);
  const pairedIn = new Set<string>();
  for (const out of outs) {
    const day = dayNumber(out.booking_date);
    let best: TxCandidate | null = null;
    let bestGap = Infinity;
    for (const inn of ins) {
      if (pairedIn.has(key(inn)) || inn.account_id === out.account_id) continue;
      if (inn.amount_pence !== -out.amount_pence) continue;
      const gap = Math.abs(dayNumber(inn.booking_date) - day);
      if (gap <= PAIR_WINDOW_DAYS && gap < bestGap) {
        best = inn;
        bestGap = gap;
      }
    }
    if (best) {
      pairedIn.add(key(best));
      kinds.set(key(out), 'transfer');
      kinds.set(key(best), 'transfer');
    }
  }

  const ownNames = ownAccounts
    .map((a) => a.name.trim().toLowerCase())
    .filter((n) => n.length >= 4);
  const namesOwnAccount = (r: TxCandidate) => {
    const text = `${r.counterparty ?? ''} ${r.description ?? ''}`.toLowerCase();
    return ownNames.some((n) => text.includes(n));
  };
  const text = (r: TxCandidate) => `${r.counterparty ?? ''} ${r.description ?? ''}`;

  // Purchases by account+merchant, for refund matching.
  const purchases = new Map<string, TxCandidate[]>();
  for (const r of rows) {
    if (r.amount_pence >= 0) continue;
    const mk = merchantKey(r);
    if (!mk) continue;
    const k = `${r.account_id}|${mk}`;
    purchases.set(k, [...(purchases.get(k) ?? []), r]);
  }
  const isRefund = (r: TxCandidate) => {
    const mk = merchantKey(r);
    if (!mk) return false;
    const day = dayNumber(r.booking_date);
    return (purchases.get(`${r.account_id}|${mk}`) ?? []).some((p) => {
      const gap = day - dayNumber(p.booking_date);
      return gap >= 0 && gap <= REFUND_WINDOW_DAYS && -p.amount_pence >= r.amount_pence;
    });
  };

  for (const r of rows) {
    if (kinds.has(key(r))) continue;
    let kind: TxKind;
    if (r.amount_pence > 0) {
      if (isRefund(r)) kind = 'refund';
      else if (r.account_kind === 'credit_card') kind = 'transfer'; // repayment received
      else if (POT_MOVE.test(text(r)) || SAVINGS_MOVE.test(text(r)) || namesOwnAccount(r))
        kind = 'transfer';
      else kind = 'income';
    } else if (r.amount_pence < 0) {
      if (
        (r.account_kind !== 'credit_card' && CARD_REPAYMENT.test(text(r))) ||
        POT_MOVE.test(text(r)) ||
        SAVINGS_MOVE.test(text(r)) ||
        namesOwnAccount(r)
      ) {
        kind = 'transfer';
      } else {
        kind = 'spend';
      }
    } else {
      kind = 'transfer'; // zero-value rows (card checks) never count as spending
    }
    kinds.set(key(r), kind);
  }
  return kinds;
}
