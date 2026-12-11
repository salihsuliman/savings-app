import {
  bucketErrorMessage,
  project,
  projectionText,
  toBucketForm,
  validateBucket,
  validateEntry,
  withProgress,
  type Bucket,
} from '../model';

const now = new Date(2026, 11, 11);
const bucket: Bucket = {
  id: 'b1',
  name: 'Holiday',
  emoji: '🏝️',
  color: 'teal',
  target_amount: 2000,
  linked_account_id: null,
  sort_order: 1,
  archived_at: null,
  account: null,
};
const b = (savedPence: number, perMonthPence: number | null) => ({
  savedPence,
  targetPence: 200000,
  perMonthPence,
});

describe('projection', () => {
  it('knows when the target is reached, whatever the pace', () => {
    expect(project(b(200000, null), now)).toEqual({ kind: 'done' });
    expect(project(b(250000, -100), now)).toEqual({ kind: 'done' });
  });
  it('says nothing without enough history, or with no growth', () => {
    expect(project(b(0, null), now).kind).toBe('unknown');
    expect(project(b(100, 0), now).kind).toBe('stalled');
    expect(project(b(100, -500), now).kind).toBe('stalled');
  });
  it('finds the month at the current pace', () => {
    // £1,200 to go at £400 a month: three months, or 92 days.
    expect(project(b(80000, 40000), now)).toEqual({ kind: 'date', date: new Date(2027, 2, 13) });
    expect(projectionText(b(80000, 40000), now)).toBe('On track for March 2027 at £400 a month');
  });
  it('gives up beyond ten years', () => {
    expect(project(b(0, 100), now).kind).toBe('far');
  });
});

describe('withProgress', () => {
  it('attaches savings, and nothing saved when there is no summary yet', () => {
    const [p] = withProgress([bucket], [{ pocket_id: 'b1', saved: 820.5, per_month: 100 }]);
    expect([p.savedPence, p.targetPence, p.perMonthPence]).toEqual([82050, 200000, 10000]);
    const [q] = withProgress([bucket], []);
    expect([q.savedPence, q.perMonthPence]).toEqual([0, null]);
  });
});

describe('the bucket form', () => {
  it('needs a name and a target', () => {
    expect(validateBucket(toBucketForm(null))).toEqual({
      ok: false,
      errors: { name: expect.any(String), target: expect.any(String) },
    });
    expect(validateBucket({ ...toBucketForm(bucket), target: '0' }).ok).toBe(false);
  });
  it('round-trips an existing bucket', () => {
    expect(validateBucket(toBucketForm(bucket))).toEqual({
      ok: true,
      values: {
        name: 'Holiday',
        emoji: '🏝️',
        color: 'teal',
        target_amount: 2000,
        linked_account_id: null,
      },
    });
  });
});

describe('logging money', () => {
  it('signs the amount', () => {
    expect(validateEntry('£50', 'in', 0)).toEqual({ ok: true, pence: 5000 });
    expect(validateEntry('12.50', 'out', 5000)).toEqual({ ok: true, pence: -1250 });
  });
  it('refuses nonsense, zero, and taking out more than there is', () => {
    expect(validateEntry('', 'in', 0).ok).toBe(false);
    expect(validateEntry('0', 'in', 0).ok).toBe(false);
    expect(validateEntry('51', 'out', 5000).ok).toBe(false);
  });
});

it('explains a taken name and a taken account differently', () => {
  expect(
    bucketErrorMessage({ code: '23505', message: 'pockets_one_bucket_per_account' }),
  ).toContain('account');
  expect(bucketErrorMessage({ code: '23505', message: 'pockets_live_name' })).toContain('name');
});
