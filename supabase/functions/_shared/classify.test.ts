import { assertEquals } from '@std/assert';

import { classifyTransactions, type OwnAccount } from './classify.ts';
import type { TxCandidate } from './normalise.ts';

const own: OwnAccount[] = [
  { id: 'cur', name: 'Everyday Current', institution: 'Bank' },
  { id: 'sav', name: 'Rainy Day Savings', institution: 'Bank' },
  { id: 'card', name: 'Credit Card', institution: 'Amex' },
];

let n = 0;
function row(p: Partial<TxCandidate> & Pick<TxCandidate, 'account_id' | 'amount_pence'>): TxCandidate {
  return {
    endute_transaction_id: p.endute_transaction_id ?? `t${++n}`,
    account_kind: p.account_id === 'card' ? 'credit_card' : p.account_id === 'sav' ? 'savings' : 'current',
    booking_date: '2026-12-01',
    description: null,
    counterparty: null,
    merchant_name: null,
    is_pending: false,
    ...p,
  };
}

function kinds(rows: TxCandidate[]) {
  const k = classifyTransactions(rows, own);
  return rows.map((r) => k.get(r.endute_transaction_id));
}

Deno.test('ordinary purchase is spend, salary is income', () => {
  assertEquals(
    kinds([
      row({ account_id: 'cur', amount_pence: -1250, merchant_name: 'Tesco' }),
      row({ account_id: 'cur', amount_pence: 285000, description: 'SALARY ACME WIDGETS' }),
    ]),
    ['spend', 'income'],
  );
});

Deno.test('card repayment pair across accounts within 3 days is a transfer on both sides', () => {
  assertEquals(
    kinds([
      row({ account_id: 'cur', amount_pence: -48000, description: 'DD PAYMENT', booking_date: '2026-12-01' }),
      row({ account_id: 'card', amount_pence: 48000, description: 'THANK YOU', booking_date: '2026-12-03' }),
    ]),
    ['transfer', 'transfer'],
  );
});

Deno.test('opposite amounts 5 days apart are not paired', () => {
  assertEquals(
    kinds([
      row({ account_id: 'cur', amount_pence: -4000, merchant_name: 'Shop', booking_date: '2026-12-01' }),
      row({ account_id: 'sav', amount_pence: 4000, description: 'BONUS', booking_date: '2026-12-06' }),
    ]),
    ['spend', 'income'],
  );
});

Deno.test('opposite amounts on the same account are not a transfer', () => {
  assertEquals(
    kinds([
      row({ account_id: 'cur', amount_pence: -2000, merchant_name: 'Argos' }),
      row({ account_id: 'cur', amount_pence: 2000, merchant_name: 'Argos' }),
    ]),
    ['spend', 'refund'],
  );
});

Deno.test('each incoming row pairs with only one outgoing row', () => {
  assertEquals(
    kinds([
      row({ account_id: 'cur', amount_pence: -10000, merchant_name: 'Shop A' }),
      row({ account_id: 'cur', amount_pence: -10000, merchant_name: 'Shop B' }),
      row({ account_id: 'sav', amount_pence: 10000, description: 'DEPOSIT' }),
    ]),
    ['transfer', 'spend', 'transfer'],
  );
});

Deno.test('pending rows never anchor a pair', () => {
  assertEquals(
    kinds([
      row({ account_id: 'cur', amount_pence: -5000, merchant_name: 'Shop', is_pending: true }),
      row({ account_id: 'sav', amount_pence: 5000, description: 'DEPOSIT' }),
    ]),
    ['spend', 'income'],
  );
});

Deno.test('one-sided card repayment from current account is a transfer', () => {
  assertEquals(
    kinds([
      row({ account_id: 'cur', amount_pence: -30000, description: 'AMERICAN EXPRESS' }),
      row({ account_id: 'cur', amount_pence: -30000, description: 'BARCLAYCARD' }),
      row({ account_id: 'cur', amount_pence: -30000, description: 'CREDIT CARD PAYMENT' }),
    ]),
    ['transfer', 'transfer', 'transfer'],
  );
});

Deno.test('a purchase on the Amex card itself stays spend', () => {
  assertEquals(
    kinds([row({ account_id: 'card', amount_pence: -2500, description: 'AMEX TRAVEL' })]),
    ['spend'],
  );
});

Deno.test('money into a credit card without a matching merchant is a repayment', () => {
  assertEquals(
    kinds([row({ account_id: 'card', amount_pence: 20000, description: 'PAYMENT RECEIVED' })]),
    ['transfer'],
  );
});

Deno.test('Monzo pot moves are transfers, Pot Noodle is spend', () => {
  assertEquals(
    kinds([
      row({ account_id: 'cur', amount_pence: -10000, description: 'TO POT HOLIDAY' }),
      row({ account_id: 'cur', amount_pence: 5000, description: 'FROM POT HOLIDAY' }),
      row({ account_id: 'cur', amount_pence: -120, merchant_name: 'Pot Noodle' }),
    ]),
    ['transfer', 'transfer', 'spend'],
  );
});

Deno.test('naming one of the user own accounts makes a transfer', () => {
  assertEquals(
    kinds([row({ account_id: 'cur', amount_pence: -25000, counterparty: 'Rainy Day Savings' })]),
    ['transfer'],
  );
});

Deno.test('refund matches an earlier purchase at the same merchant on the same account', () => {
  assertEquals(
    kinds([
      row({ account_id: 'card', amount_pence: -6499, merchant_name: 'Screwfix', booking_date: '2026-11-20' }),
      row({ account_id: 'card', amount_pence: 2499, merchant_name: 'Screwfix', booking_date: '2026-12-02' }),
    ]),
    ['spend', 'refund'],
  );
});

Deno.test('money in larger than the earlier purchase is not a refund', () => {
  assertEquals(
    kinds([
      row({ account_id: 'cur', amount_pence: -500, merchant_name: 'Vinted', booking_date: '2026-11-20' }),
      row({ account_id: 'cur', amount_pence: 4000, merchant_name: 'Vinted', booking_date: '2026-12-02' }),
    ]),
    ['spend', 'income'],
  );
});

Deno.test('refund before the purchase date is not a refund', () => {
  assertEquals(
    kinds([
      row({ account_id: 'cur', amount_pence: -2000, merchant_name: 'Argos', booking_date: '2026-12-05' }),
      row({ account_id: 'cur', amount_pence: 1000, merchant_name: 'Argos', booking_date: '2026-12-01' }),
    ]),
    ['spend', 'income'],
  );
});

Deno.test('zero-value card checks never count as spend', () => {
  assertEquals(kinds([row({ account_id: 'cur', amount_pence: 0, merchant_name: 'Uber' })]), ['transfer']);
});
