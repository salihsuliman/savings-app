import {
  displayName,
  type FeedRow,
  groupByDay,
  searchFilter,
  searchPattern,
  tidy,
  totalSpentPence,
} from '../model';

let n = 0;
function tx(p: Partial<FeedRow>): FeedRow {
  return {
    id: `t${++n}`,
    booking_date: '2026-12-10',
    amount: -1,
    currency: 'GBP',
    kind: 'spend',
    is_pending: false,
    merchant_name: null,
    description: null,
    counterparty: null,
    brand_domain: null,
    category_source: 'none',
    account: null,
    pocket: null,
    ...p,
  };
}

describe('groupByDay', () => {
  it('puts a header before each day with spent and money-in totals', () => {
    const rows = [
      tx({ booking_date: '2026-12-10', amount: -4.35 }),
      tx({ booking_date: '2026-12-10', amount: -2.9 }),
      tx({ booking_date: '2026-12-10', amount: 2800, kind: 'income' }),
      tx({ booking_date: '2026-12-10', amount: -250, kind: 'transfer' }),
      tx({ booking_date: '2026-12-09', amount: 12.99, kind: 'refund' }),
    ];
    const items = groupByDay(rows);
    expect(items.map((i) => i.type)).toEqual(['day', 'tx', 'tx', 'tx', 'tx', 'day', 'tx']);
    expect(items[0]).toMatchObject({ day: '2026-12-10', spentPence: 725, inPence: 280000 });
    expect(items[5]).toMatchObject({ day: '2026-12-09', spentPence: 0, inPence: 1299 });
  });
  it('returns nothing for no rows', () => {
    expect(groupByDay([])).toEqual([]);
  });
});

describe('names', () => {
  it('prefers the merchant name, then counterparty, then the description', () => {
    expect(displayName({ merchant_name: 'Tesco', counterparty: 'X', description: 'Y' })).toBe(
      'Tesco',
    );
    expect(
      displayName({ merchant_name: null, counterparty: 'Employer Ltd', description: 'Y' }),
    ).toBe('Employer Ltd');
    expect(displayName({ merchant_name: null, counterparty: null, description: null })).toBe(
      'Unknown',
    );
  });
  it('tidies shouting bank text but leaves mixed case alone', () => {
    expect(tidy('PRET A MANGER')).toBe('Pret A Manger');
    expect(tidy('  TFL   TRAVEL CH ')).toBe('Tfl Travel Ch');
    expect(tidy('McDonald’s')).toBe('McDonald’s');
  });
});

describe('totals', () => {
  it('counts only spending', () => {
    expect(
      totalSpentPence([
        { kind: 'spend', amount: -10 },
        { kind: 'spend', amount: -0.5 },
        { kind: 'income', amount: 100 },
        { kind: 'transfer', amount: -50 },
      ]),
    ).toBe(1050);
  });
});

describe('search', () => {
  it('strips characters that would change the filter', () => {
    expect(searchPattern('tesco')).toBe('%tesco%');
    expect(searchPattern('a,b),merchant_name.eq.x')).toBe('%a b merchant name eq x%');
    expect(searchPattern('100%')).toBe('%100%');
    expect(searchPattern(' x ')).toBeNull();
    expect(searchPattern('')).toBeNull();
  });
  it('searches merchant, description and counterparty', () => {
    expect(searchFilter('pret')).toBe(
      'merchant_name.ilike.%pret%,description.ilike.%pret%,counterparty.ilike.%pret%',
    );
    expect(searchFilter('*')).toBeNull();
  });
});
