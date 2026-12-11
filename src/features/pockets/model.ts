/** Pocket shapes and pure helpers. */
import type { PocketSummary } from '@/features/home/model';
import { toPence } from '@/lib/format';
import { isPocketColor, type PocketColor, pocketColorNames } from '@/theme/tokens';

export type Pocket = {
  id: string;
  name: string;
  emoji: string | null;
  color: string | null;
  description: string | null;
  monthly_budget: number | null;
  is_system: boolean;
  /** Whether it counts towards "You spent". */
  in_total: boolean;
  sort_order: number;
  archived_at: string | null;
};

export type PocketWithSpend = Pocket & {
  /** Null when there's no budget; a budget of £0 counts as none. */
  budgetPence: number | null;
  spentPence: number;
};

/** Pockets with this period's spending attached. */
export function withSpend(
  pockets: Pocket[],
  summary: Pick<PocketSummary, 'pocket_id' | 'spent'>[],
): PocketWithSpend[] {
  const spent = new Map(summary.map((s) => [s.pocket_id, toPence(s.spent)]));
  return pockets.map((p) => ({
    ...p,
    budgetPence: toPence(p.monthly_budget) || null,
    spentPence: spent.get(p.id) ?? 0,
  }));
}

export const POCKET_EMOJI = [
  '🛒', '🍫', '🍜', '☕', '🍻', '🏠', '💡', '📱', '🚆', '🚗', '⛽', '✈️',
  '🏝️', '🎬', '🎮', '🎵', '📚', '👕', '💇', '💊', '🏋️', '🐾', '👶', '🎁',
  '🛠️', '🧹', '💻', '🎓', '💼', '🧾', '💳', '❤️',
  '🎯',
  '💍',
  '🏦',
] as const; // prettier-ignore

export const POCKET_COLORS = pocketColorNames;

export const NAME_MAX = 40;
export const DESCRIPTION_MAX = 140;

export type PocketForm = {
  name: string;
  emoji: string;
  color: PocketColor;
  budget: string;
  description: string;
  inTotal: boolean;
};

export type PocketValues = {
  name: string;
  emoji: string;
  color: string;
  monthly_budget: number | null;
  description: string | null;
  in_total: boolean;
};

export type FormErrors = Partial<Record<'name' | 'budget', string>>;

/** "400", "£1,200.50", "" → pence, or null for empty, or undefined when it isn't an amount. */
export function parseBudget(text: string): number | null | undefined {
  const t = text.replace(/[£,\s]/g, '');
  if (t === '') return null;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) return undefined;
  return Math.round(Number(t) * 100);
}

export function toForm(pocket: Pocket | null, existing: Pick<Pocket, 'color'>[] = []): PocketForm {
  if (pocket) {
    return {
      name: pocket.name,
      emoji: pocket.emoji ?? POCKET_EMOJI[0],
      color: isPocketColor(pocket.color) ? pocket.color : 'slate',
      budget: pocket.monthly_budget === null ? '' : budgetText(pocket.monthly_budget),
      description: pocket.description ?? '',
      inTotal: pocket.in_total,
    };
  }
  // A new pocket starts on a colour no other pocket uses, if there is one.
  const used = new Set(existing.map((p) => p.color));
  return {
    name: '',
    emoji: POCKET_EMOJI[0],
    color: POCKET_COLORS.find((c) => !used.has(c)) ?? 'green',
    budget: '',
    description: '',
    inTotal: true,
  };
}

function budgetText(amount: number): string {
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

export function validateForm(
  form: PocketForm,
): { ok: true; values: PocketValues } | { ok: false; errors: FormErrors } {
  const errors: FormErrors = {};
  const name = form.name.trim();
  if (!name) errors.name = 'Give the pocket a name.';
  else if (name.length > NAME_MAX) errors.name = `Keep the name under ${NAME_MAX} characters.`;
  const budget = parseBudget(form.budget);
  if (budget === undefined) errors.budget = 'Enter an amount in pounds, like 400 or 59.99.';
  if (errors.name || errors.budget) return { ok: false, errors };
  return {
    ok: true,
    values: {
      name,
      emoji: form.emoji,
      color: form.color,
      monthly_budget: budget ? budget / 100 : null,
      description: form.description.trim().slice(0, DESCRIPTION_MAX) || null,
      in_total: form.inTotal,
    },
  };
}

/** Ids with the one at `index` moved by `by` places. Unchanged at either end. */
export function moved(ids: string[], index: number, by: -1 | 1): string[] {
  const to = index + by;
  if (index < 0 || index >= ids.length || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** "tesco stores" → "Tesco Stores", for showing saved merchant rules. */
export function ruleName(matchKey: string): string {
  return matchKey.replace(/(^|[\s&])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
}

/** What happened after a move, in words. */
export function movedMessage(
  pocket: string,
  merchant: string | null,
  everyTime: boolean,
  pastMoved: number,
): string {
  const parts = [`Moved to ${pocket}.`];
  if (everyTime && merchant) parts.push(`${merchant} will go here every time.`);
  if (pastMoved > 0)
    parts.push(`${pastMoved} other ${pastMoved === 1 ? 'transaction' : 'transactions'} moved too.`);
  return parts.join(' ');
}

/** Database errors in plain words. */
export function pocketErrorMessage(error: unknown): string {
  const e = error as { code?: string; message?: string } | null;
  if (e?.code === '23505') return 'You already have a pocket with that name.';
  if (e?.message?.includes('pocket_not_available')) return 'That pocket isn’t available any more.';
  if (e?.message?.includes('transaction_not_found'))
    return 'That transaction has changed since you opened it. Close it and try again.';
  return 'Couldn’t save that. Check your connection and try again.';
}
