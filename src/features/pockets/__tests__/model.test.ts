import {
  moved,
  movedMessage,
  parseBudget,
  pocketErrorMessage,
  ruleName,
  toForm,
  validateForm,
  withSpend,
  type Pocket,
} from '../model';

const pocket = (p: Partial<Pocket> = {}): Pocket => ({
  id: 'p1',
  name: 'Food',
  emoji: '🛒',
  color: 'green',
  description: null,
  monthly_budget: 400,
  is_system: false,
  in_total: true,
  sort_order: 1,
  archived_at: null,
  ...p,
});

describe('withSpend', () => {
  it('attaches this period’s spending, or zero', () => {
    const [a, b] = withSpend(
      [pocket(), pocket({ id: 'p2', monthly_budget: null })],
      [{ pocket_id: 'p1', spent: 131.86 }],
    );
    expect([a.budgetPence, a.spentPence]).toEqual([40000, 13186]);
    expect([b.budgetPence, b.spentPence]).toEqual([null, 0]);
  });
  it('treats a £0 budget as no budget', () => {
    expect(withSpend([pocket({ monthly_budget: 0 })], [])[0].budgetPence).toBeNull();
  });
});

describe('parseBudget', () => {
  it('reads amounts the way people type them', () => {
    expect(parseBudget('400')).toBe(40000);
    expect(parseBudget(' £1,200.50 ')).toBe(120050);
    expect(parseBudget('59.9')).toBe(5990);
    expect(parseBudget('')).toBeNull();
  });
  it('rejects anything that is not an amount', () => {
    for (const t of ['abc', '-5', '1.234', '1.', '12345678', '5e3'])
      expect(parseBudget(t)).toBeUndefined();
  });
});

describe('the form', () => {
  it('needs a name and a sensible budget', () => {
    const r = validateForm({ ...toForm(null), name: '  ', budget: 'lots' });
    expect(r).toEqual({
      ok: false,
      errors: { name: expect.any(String), budget: expect.any(String) },
    });
  });
  it('cleans up what it saves', () => {
    const r = validateForm({ ...toForm(null), name: ' Snacks ', budget: '60', description: ' ' });
    expect(r).toMatchObject({
      ok: true,
      values: { name: 'Snacks', monthly_budget: 60, description: null },
    });
  });
  it('round-trips an existing pocket', () => {
    const r = validateForm(toForm(pocket({ monthly_budget: 59.5, description: 'Coffee' })));
    expect(r).toMatchObject({ ok: true, values: { monthly_budget: 59.5, description: 'Coffee' } });
  });
  it('starts a new pocket on an unused colour', () => {
    expect(toForm(null, [{ color: 'green' }, { color: 'amber' }]).color).toBe('blue');
  });
});

describe('moved', () => {
  it('swaps neighbours and stops at the ends', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    expect(moved(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moved(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });
});

describe('wording', () => {
  it('names rules readably', () => {
    expect(ruleName('tesco stores')).toBe('Tesco Stores');
    expect(ruleName('m&s simply food')).toBe('M&S Simply Food');
  });
  it('says what a move did', () => {
    expect(movedMessage('Food', 'Tesco', false, 0)).toBe('Moved to Food.');
    expect(movedMessage('Food', 'Tesco', true, 1)).toBe(
      'Moved to Food. Tesco will go here every time. 1 other transaction moved too.',
    );
  });
  it('explains a duplicate name', () => {
    expect(pocketErrorMessage({ code: '23505' })).toContain('already have');
  });
});
