/** Numbers for the Home headline and overview card. Pure, unit-tested. */
import type { AccountOverview } from '@/features/accounts/queries';
import { toPence } from '@/lib/format';

export type PocketSummary = {
  pocket_id: string;
  is_system: boolean;
  monthly_budget: number | null;
  spent: number;
  remaining: number | null;
};

export type HomeNumbers = {
  /** Current and savings balances added up (credit cards are shown as spend instead). */
  balancePence: number;
  balanceAccounts: number;
  /** Sum of pocket budgets; null when no pocket has a budget yet. */
  budgetPence: number | null;
  /** Budget minus spending in budgeted pockets; negative when over. */
  leftPence: number | null;
  /** Newest balance fetch across accounts. */
  updatedAt: string | null;
  currency: string;
};

/** `accounts` are the ones shown on Home; `pockets` the ones that count as spent. */
export function homeNumbers(accounts: AccountOverview[], pockets: PocketSummary[]): HomeNumbers {
  const cash = accounts.filter((a) => a.kind === 'current' || a.kind === 'savings');
  const budgeted = pockets.filter((p) => (p.monthly_budget ?? 0) > 0);
  const budgetPence = budgeted.length
    ? budgeted.reduce((t, p) => t + toPence(p.monthly_budget), 0)
    : null;
  const spentInBudgeted = budgeted.reduce((t, p) => t + toPence(p.spent), 0);
  const updatedAt =
    accounts
      .map((a) => a.balance_fetched_at)
      .filter((x): x is string => !!x)
      .sort()
      .at(-1) ?? null;
  return {
    balancePence: cash.reduce((t, a) => t + toPence(a.balance), 0),
    balanceAccounts: cash.length,
    budgetPence,
    leftPence: budgetPence === null ? null : budgetPence - spentInBudgeted,
    updatedAt,
    currency: accounts[0]?.currency ?? 'GBP',
  };
}

/** Under "You spent": which pockets were left out, so the number is never a mystery. */
export function spentCaption(leftOut: string[]): string {
  if (leftOut.length === 0) return 'Across all your accounts and cards';
  if (leftOut.length <= 2) return `Not counting ${leftOut.join(' or ')}`;
  return `Not counting ${leftOut.length} pockets`;
}
