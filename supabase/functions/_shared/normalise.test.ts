import { assertEquals, assertThrows } from '@std/assert';

import type { EnduteTransaction } from './endute.ts';
import {
  fromPence,
  mapAccountKind,
  merchantKey,
  toCandidate,
  toPence,
  toTransactionRow,
} from './normalise.ts';

Deno.test('toPence parses decimal strings exactly', () => {
  assertEquals(toPence('-12.80'), -1280);
  assertEquals(toPence('-12.8'), -1280);
  assertEquals(toPence('0.10'), 10);
  assertEquals(toPence('1284.5600'), 128456);
  assertEquals(toPence('1284.5650'), 128457); // 4 dp balance rounds half up
  assertEquals(toPence('-0.004'), 0); // rounds to zero, no negative zero
  assertEquals(toPence('.5'), 50);
  assertThrows(() => toPence('12,50'));
  assertThrows(() => toPence('abc'));
});

Deno.test('fromPence formats two decimal places', () => {
  assertEquals(fromPence(-1280), '-12.80');
  assertEquals(fromPence(5), '0.05');
  assertEquals(fromPence(-5), '-0.05');
  assertEquals(fromPence(0), '0.00');
  assertEquals(fromPence(toPence('0.1') + toPence('0.2')), '0.30'); // no float drift
});

Deno.test('mapAccountKind covers every documented account_type', () => {
  assertEquals(mapAccountKind('current'), 'current');
  assertEquals(mapAccountKind('cash'), 'current');
  assertEquals(mapAccountKind('savings'), 'savings');
  assertEquals(mapAccountKind('credit_card'), 'credit_card');
  assertEquals(mapAccountKind('loan'), 'other');
  assertEquals(mapAccountKind('investment'), 'other');
  assertEquals(mapAccountKind(null), 'other');
});

Deno.test('merchantKey normalises merchant text', () => {
  assertEquals(
    merchantKey({ merchant_name: 'Tesco Stores Ltd', counterparty: null, description: null }),
    'tesco stores',
  );
  assertEquals(
    merchantKey({ merchant_name: null, counterparty: null, description: 'PAYPAL *SPOTIFY 123' }),
    'paypal',
  );
  assertEquals(merchantKey({ merchant_name: null, counterparty: null, description: null }), null);
  assertEquals(merchantKey({ merchant_name: '***', counterparty: null, description: null }), null);
  // Same cases as public.merchant_key() in supabase/tests/database/pockets.test.sql.
  const key = (m: string | null, c: string | null, d: string | null) =>
    merchantKey({ merchant_name: m, counterparty: c, description: d });
  assertEquals(key(null, 'M&S Simply-Food', 'x'), 'm&s simply food');
  assertEquals(key(null, null, 'TFL.GOV.UK/CP'), 'tfl gov cp');
  assertEquals(key('London Ltd', null, null), null);
});

function tx(amount: string): EnduteTransaction {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    booking_date: '2026-12-01',
    value_date: null,
    amount,
    currency: 'GBP',
    description: 'SHOP',
    counterparty: null,
    enrichment: { merchant_name: 'Shop', category: null, brand_domain: null, confidence: 0.9, source: 'curated' },
    sandbox: true,
    upstream_transaction_id: null,
    merchant_category_code: '5411',
    bank_transaction_code: null,
    proprietary_bank_transaction_code: null,
    end_to_end_id: null,
    mandate_id: null,
    entry_reference: null,
    pending: false,
  };
}

Deno.test('amount_sign flips a card that reports purchases as positive', () => {
  const card = { id: 'acc', kind: 'credit_card' as const, amount_sign: -1 };
  assertEquals(toCandidate(tx('25.00'), card).amount_pence, -2500);
  const row = toTransactionRow(tx('25.00'), -1, 'spend');
  assertEquals(row.amount, '-25.00');
  assertEquals(row.raw_amount, '25.00');
  assertEquals(row.mcc, '5411');
  assertEquals(row.enrichment_confidence, 0.9);
});

Deno.test('amount_sign of 1 keeps the reported sign', () => {
  const row = toTransactionRow(tx('-3.20'), 1, 'spend');
  assertEquals(row.amount, '-3.20');
  assertEquals(row.raw_amount, '-3.20');
});
