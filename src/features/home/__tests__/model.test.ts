import type { AccountOverview } from '@/features/accounts/queries';

import { homeNumbers, spentCaption } from '../model';

function account(p: Partial<AccountOverview>): AccountOverview {
  return {
    id: 'a',
    name: 'A',
    institution: 'Lloyds Personal',
    kind: 'current',
    currency: 'GBP',
    balance: 0,
    balance_fetched_at: null,
    last_synced_at: null,
    spent_this_period: 0,
    period_start: '2026-12-01',
    period_end: '2026-12-31',
    is_hidden: false,
    hide_amount: false,
    ...p,
  };
}

describe('homeNumbers', () => {
  const accounts = [
    account({
      id: '1',
      balance: 2410.6,
      spent_this_period: 125.36,
      balance_fetched_at: '2026-12-11T10:00:00Z',
    }),
    account({
      id: '2',
      kind: 'savings',
      balance: 5200,
      spent_this_period: 0,
      balance_fetched_at: '2026-12-11T12:00:00Z',
    }),
    account({ id: '3', kind: 'credit_card', balance: -312.4, spent_this_period: 85.5 }),
  ];

  it('adds current and savings balances but not cards', () => {
    const n = homeNumbers(accounts, []);
    expect(n.balancePence).toBe(761060);
    expect(n.balanceAccounts).toBe(2);
  });
  it('says which pockets are left out of the spent total', () => {
    expect(spentCaption([])).toBe('Across all your accounts and cards');
    expect(spentCaption(['Investing'])).toBe('Not counting Investing');
    expect(spentCaption(['Investing', 'Rent'])).toBe('Not counting Investing or Rent');
    expect(spentCaption(['A', 'B', 'C'])).toBe('Not counting 3 pockets');
  });
  it('has no budget until a pocket has one', () => {
    const n = homeNumbers(accounts, [
      { pocket_id: 'other', is_system: true, monthly_budget: null, spent: 23.69, remaining: null },
    ]);
    expect(n.budgetPence).toBeNull();
    expect(n.leftPence).toBeNull();
  });
  it('works out what is left across budgeted pockets only', () => {
    const n = homeNumbers(accounts, [
      {
        pocket_id: 'food',
        is_system: false,
        monthly_budget: 400,
        spent: 131.86,
        remaining: 268.14,
      },
      { pocket_id: 'snacks', is_system: false, monthly_budget: 60, spent: 70, remaining: -10 },
      { pocket_id: 'other', is_system: true, monthly_budget: null, spent: 23.69, remaining: null },
    ]);
    expect(n.budgetPence).toBe(46000);
    expect(n.leftPence).toBe(25814);
  });
  it('reports the newest balance time', () => {
    expect(homeNumbers(accounts, []).updatedAt).toBe('2026-12-11T12:00:00Z');
    expect(homeNumbers([], []).updatedAt).toBeNull();
  });
});
