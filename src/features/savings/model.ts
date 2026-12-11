/** Savings buckets: shapes and pure helpers. */
import { isPocketColor, type PocketColor } from '@/theme/tokens';
import { NAME_MAX, parseBudget, POCKET_EMOJI } from '@/features/pockets/model';
import { formatMoneyShort, toPence } from '@/lib/format';

export type Bucket = {
  id: string;
  name: string;
  emoji: string | null;
  color: string | null;
  target_amount: number | null;
  linked_account_id: string | null;
  sort_order: number;
  archived_at: string | null;
  account: { id: string; name: string; institution: string } | null;
};

export type BucketSummary = { pocket_id: string; saved: number; per_month: number | null };

export type BucketWithProgress = Bucket & {
  savedPence: number;
  targetPence: number;
  /** Pace over the last 90 days; null until there's enough history. */
  perMonthPence: number | null;
};

export function withProgress(buckets: Bucket[], summary: BucketSummary[]): BucketWithProgress[] {
  const byId = new Map(summary.map((s) => [s.pocket_id, s]));
  return buckets.map((b) => {
    const s = byId.get(b.id);
    return {
      ...b,
      savedPence: toPence(s?.saved),
      targetPence: toPence(b.target_amount),
      perMonthPence: s?.per_month == null ? null : toPence(s.per_month),
    };
  });
}

const DAYS_PER_MONTH = 365.25 / 12;
const TEN_YEARS = 3653;

export type Projection =
  | { kind: 'done' }
  /** Not enough history to say. */
  | { kind: 'unknown' }
  /** Not growing. */
  | { kind: 'stalled' }
  | { kind: 'far' }
  | { kind: 'date'; date: Date };

export function project(
  b: Pick<BucketWithProgress, 'savedPence' | 'targetPence' | 'perMonthPence'>,
  now = new Date(),
): Projection {
  if (b.savedPence >= b.targetPence) return { kind: 'done' };
  if (b.perMonthPence === null) return { kind: 'unknown' };
  if (b.perMonthPence <= 0) return { kind: 'stalled' };
  const days = Math.ceil(((b.targetPence - b.savedPence) / b.perMonthPence) * DAYS_PER_MONTH);
  if (days > TEN_YEARS) return { kind: 'far' };
  return { kind: 'date', date: new Date(now.getFullYear(), now.getMonth(), now.getDate() + days) };
}

const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function projectionText(
  b: Pick<BucketWithProgress, 'savedPence' | 'targetPence' | 'perMonthPence'>,
  now = new Date(),
): string {
  const p = project(b, now);
  switch (p.kind) {
    case 'done':
      return 'Target reached';
    case 'unknown':
      return 'We’ll estimate a finish date after two weeks';
    case 'stalled':
      return 'Not growing at the moment';
    case 'far':
      return 'More than 10 years away at this pace';
    case 'date':
      return `On track for ${monthNames[p.date.getMonth()]} ${p.date.getFullYear()} at ${formatMoneyShort(b.perMonthPence ?? 0)} a month`;
  }
}

export type BucketForm = {
  name: string;
  emoji: string;
  color: PocketColor;
  target: string;
  /** Null = the user logs money by hand. */
  accountId: string | null;
};

export type BucketValues = {
  name: string;
  emoji: string;
  color: string;
  target_amount: number;
  linked_account_id: string | null;
};

export function toBucketForm(b: Bucket | null): BucketForm {
  return {
    name: b?.name ?? '',
    emoji: b?.emoji ?? POCKET_EMOJI[0],
    color: isPocketColor(b?.color) ? b.color : 'teal',
    target: b?.target_amount ? String(b.target_amount) : '',
    accountId: b?.linked_account_id ?? null,
  };
}

export function validateBucket(
  form: BucketForm,
):
  | { ok: true; values: BucketValues }
  | { ok: false; errors: Partial<Record<'name' | 'target', string>> } {
  const errors: Partial<Record<'name' | 'target', string>> = {};
  const name = form.name.trim();
  if (!name) errors.name = 'Give it a name.';
  else if (name.length > NAME_MAX) errors.name = `Keep the name under ${NAME_MAX} characters.`;
  const target = parseBudget(form.target);
  if (!target) errors.target = 'Enter how much you want to save, like 2000.';
  if (errors.name || !target) return { ok: false, errors };
  return {
    ok: true,
    values: {
      name,
      emoji: form.emoji,
      color: form.color,
      target_amount: target / 100,
      linked_account_id: form.accountId,
    },
  };
}

/** An amount typed for a deposit or withdrawal → signed pence, or why not. */
export function validateEntry(
  text: string,
  direction: 'in' | 'out',
  savedPence: number,
): { ok: true; pence: number } | { ok: false; error: string } {
  const pence = parseBudget(text);
  if (!pence) return { ok: false, error: 'Enter an amount in pounds, like 50 or 12.50.' };
  if (direction === 'out' && pence > savedPence)
    return { ok: false, error: 'That’s more than is in this bucket.' };
  return { ok: true, pence: direction === 'in' ? pence : -pence };
}

export function bucketErrorMessage(error: unknown): string {
  const e = error as { code?: string; message?: string } | null;
  if (e?.code === '23505')
    return e.message?.includes('one_bucket_per_account')
      ? 'Another bucket already uses that account.'
      : 'You already have a pocket or bucket with that name.';
  return 'Couldn’t save that. Check your connection and try again.';
}
