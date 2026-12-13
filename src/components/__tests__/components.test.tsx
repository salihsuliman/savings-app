import { fireEvent, render, screen } from '@testing-library/react-native';

import type { FeedRow } from '@/features/transactions/model';
import { palettes } from '@/theme/tokens';

import { BankLogo } from '../BankLogo';
import { DayHeader } from '../DayHeader';
import { Money } from '../Money';
import { PocketTile } from '../PocketTile';
import { TransactionRow } from '../TransactionRow';

const J = /⁠/g;
const visible = (id: string) => flatten(screen.getByTestId(id) as never);
function flatten(node: { props: { children?: unknown } }): string {
  const c = node.props.children;
  const walk = (x: unknown): string =>
    x === null || x === undefined || typeof x === 'boolean'
      ? ''
      : typeof x === 'string' || typeof x === 'number'
        ? String(x)
        : Array.isArray(x)
          ? x.map(walk).join('')
          : typeof x === 'object' && x && 'props' in x
            ? walk((x as { props: { children?: unknown } }).props.children)
            : '';
  return walk(c).replace(J, '');
}

describe('Money', () => {
  it('shows pounds and pence, with a spoken label', async () => {
    await render(<Money pence={241060} size="display" testID="m" />);
    expect(visible('m')).toBe('£2,410.60');
    expect(screen.getByTestId('m').props.accessibilityLabel).toBe('2,410 pounds 60');
  });
  it('joins every character so the number cannot wrap', async () => {
    await render(<Money pence={123456} testID="m" />);
    const text = flatten(screen.getByTestId('m') as never);
    expect(text).toBe('£1,234.56');
    // The pounds part is one string with a word joiner between every character.
    const first = [screen.getByTestId('m').props.children].flat()[0] as string;
    expect(first).toBe(['£', '1', ',', '2', '3', '4'].join('⁠'));
  });
  it('shows money in green with a plus', async () => {
    await render(
      <Money pence={1299} signMode="always" testID="m" accessibilitySuffix="received" />,
    );
    expect(visible('m')).toBe('+£12.99');
    const style = [screen.getByTestId('m').props.style].flat(3);
    expect(style.some((s) => s && s.color === palettes.light.moneyIn)).toBe(true);
    expect(screen.getByTestId('m').props.accessibilityLabel).toBe('plus 12 pounds 99 received');
  });
  it('shows spending without a minus when asked', async () => {
    await render(<Money pence={-435} signMode="never" testID="m" />);
    expect(visible('m')).toBe('£4.35');
  });
});

function tx(p: Partial<FeedRow>): FeedRow {
  return {
    id: 'tx1',
    booking_date: '2026-12-10',
    amount: -4.35,
    currency: 'GBP',
    kind: 'spend',
    is_pending: false,
    merchant_name: 'Pret A Manger',
    description: 'PRET A MANGER',
    counterparty: null,
    brand_domain: null,
    category_source: 'ai',
    hidden: false,
    display_name: null,
    account: { id: 'a1', name: 'Current', institution: 'Lloyds Personal', kind: 'current' },
    pocket: {
      id: 'p1',
      name: 'Snacks',
      emoji: '🍫',
      color: 'amber',
      kind: 'spending',
      in_total: true,
    },
    ...p,
  };
}

describe('TransactionRow', () => {
  it('describes a purchase for screen readers and opens on press', async () => {
    const onPress = jest.fn();
    await render(<TransactionRow tx={tx({})} onPress={onPress} showAccount />);
    const row = screen.getByTestId('tx-row-tx1');
    expect(row.props.accessibilityLabel).toBe(
      'Pret A Manger, spent 4 pounds 35, Snacks pocket, from Current',
    );
    expect(screen.getByText('Snacks', { exact: false })).toBeTruthy();
    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledWith('tx1');
  });
  it('shows income with a plus and its type instead of a pocket', async () => {
    await render(
      <TransactionRow
        tx={tx({
          amount: 2800,
          kind: 'income',
          merchant_name: null,
          counterparty: 'Employer Ltd',
          pocket: null,
        })}
        onPress={() => {}}
      />,
    );
    expect(visible('tx-amount-tx1')).toBe('+£2,800.00');
    expect(screen.getByText('Money in')).toBeTruthy();
  });
  it('marks pending rows', async () => {
    await render(<TransactionRow tx={tx({ is_pending: true })} onPress={() => {}} />);
    expect(screen.getByText('Pending')).toBeTruthy();
    expect(screen.getByTestId('tx-row-tx1').props.accessibilityLabel).toContain('pending');
  });
  it('shows the pocket a transfer was put in, or that it is a transfer', async () => {
    await render(<TransactionRow tx={tx({ kind: 'transfer', amount: -250 })} onPress={() => {}} />);
    expect(screen.getByText('Snacks', { exact: false })).toBeTruthy();
    await render(
      <TransactionRow
        tx={tx({ id: 'tx2', kind: 'transfer', amount: -250, pocket: null })}
        onPress={() => {}}
      />,
    );
    expect(screen.getByText('Transfer')).toBeTruthy();
  });
});

describe('DayHeader', () => {
  it('shows the day spend', async () => {
    await render(<DayHeader day="2025-01-06" spentPence={1240} inPence={0} />);
    expect(screen.getByText('£12.40 spent')).toBeTruthy();
  });
  it('shows money in on a day with no spending', async () => {
    await render(<DayHeader day="2025-01-06" spentPence={0} inPence={280000} />);
    expect(screen.getByText('+£2,800.00 in')).toBeTruthy();
  });
});

describe('PocketTile', () => {
  it('shows what is left of the budget', async () => {
    await render(
      <PocketTile
        id="p"
        name="Food"
        emoji="🛒"
        color="green"
        budgetPence={40000}
        spentPence={9100}
      />,
    );
    expect(screen.getByText('left')).toBeTruthy();
    expect(screen.getByTestId('pocket-tile-p').props.accessibilityLabel).toBe(
      'Food, 309 pounds left of 400 pounds',
    );
  });
  it('says "over" in words, not just in red', async () => {
    await render(
      <PocketTile
        id="p"
        name="Snacks"
        emoji="🍫"
        color="amber"
        budgetPence={6000}
        spentPence={7000}
      />,
    );
    expect(screen.getByText('over')).toBeTruthy();
    expect(screen.getByTestId('pocket-tile-p').props.accessibilityLabel).toBe(
      'Snacks, 10 pounds over budget',
    );
  });
});

describe('BankLogo', () => {
  it('falls back to an initial for unknown banks and small sizes', async () => {
    await render(<BankLogo institution="Endute Sandbox Bank" size={40} />);
    expect(screen.getByText('E', { includeHiddenElements: true })).toBeTruthy();
  });
  it('uses the initial below 40 points even for known banks', async () => {
    await render(<BankLogo institution="Lloyds Personal" size={24} />);
    expect(screen.getByText('L', { includeHiddenElements: true })).toBeTruthy();
  });
});
