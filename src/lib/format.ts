/** Money, date and time formatting. Pure functions, unit-tested. */

/** Supabase returns numeric columns as numbers; tolerate strings and nulls. */
export function toPence(amount: number | string | null | undefined): number {
  if (amount === null || amount === undefined || amount === '') return 0;
  const n = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export function sumPence(amounts: (number | string | null | undefined)[]): number {
  return amounts.reduce<number>((total, a) => total + toPence(a), 0);
}

const symbols: Record<string, string> = { GBP: '£', EUR: '€', USD: '$' };

export type MoneyParts = {
  /** '-' for money out when shown, '+' for money in when asked for, otherwise ''. */
  sign: '' | '-' | '+';
  symbol: string;
  /** Whole units with thousands separators, e.g. "2,410". */
  whole: string;
  /** Two-digit fraction, e.g. "60". */
  fraction: string;
};

export type SignMode = 'negative-only' | 'always' | 'never';

export function moneyParts(
  pence: number,
  currency = 'GBP',
  signMode: SignMode = 'negative-only',
): MoneyParts {
  const abs = Math.abs(pence);
  const whole = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = String(abs % 100).padStart(2, '0');
  let sign: MoneyParts['sign'] = '';
  if (signMode !== 'never' && pence < 0) sign = '-';
  if (signMode === 'always' && pence > 0) sign = '+';
  return { sign, symbol: symbols[currency] ?? `${currency} `, whole, fraction };
}

/** "£2,410.60", "-£4.35", "+£2,800.00". Uses a real minus sign for screen readers and display. */
export function formatMoney(pence: number, currency = 'GBP', signMode: SignMode = 'negative-only') {
  const p = moneyParts(pence, currency, signMode);
  const sign = p.sign === '-' ? '−' : p.sign;
  return `${sign}${p.symbol}${p.whole}.${p.fraction}`;
}

/** Rounded to whole pounds for headlines: "£1,627". */
export function formatMoneyShort(pence: number, currency = 'GBP') {
  const p = moneyParts(Math.round(pence / 100) * 100, currency);
  return `${p.sign === '-' ? '−' : ''}${p.symbol}${p.whole}`;
}

/** Spoken form for screen readers: "2,410 pounds 60", "minus 4 pounds 35". */
export function moneyLabel(pence: number, currency = 'GBP') {
  const p = moneyParts(pence, currency);
  const unit = currency === 'GBP' ? 'pounds' : currency;
  return `${p.sign === '-' ? 'minus ' : ''}${p.whole} ${unit}${p.fraction === '00' ? '' : ` ${p.fraction}`}`;
}

/** Date-only strings (YYYY-MM-DD) as a local calendar date, never shifted by time zone. */
export function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function toDayString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysBetween(a: Date, b: Date) {
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86_400_000);
}

const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLong = [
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

/** "Today", "Yesterday", "Mon 8 Dec", or "Mon 8 Dec 2025" outside the current year. */
export function dayLabel(day: string, now = new Date()): string {
  const date = parseDay(day);
  const diff = daysBetween(date, now);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  const base = `${weekday[date.getDay()]} ${date.getDate()} ${month[date.getMonth()]}`;
  return date.getFullYear() === now.getFullYear() ? base : `${base} ${date.getFullYear()}`;
}

/** "8 December 2026". */
export function longDate(day: string): string {
  const date = parseDay(day);
  return `${date.getDate()} ${monthLong[date.getMonth()]} ${date.getFullYear()}`;
}

/** "3 Mar". */
export function shortDate(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate()} ${month[date.getMonth()]}`;
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", "8 Dec". */
export function relativeTime(iso: string | null | undefined, now = new Date()): string | null {
  if (!iso) return null;
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return null;
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = daysBetween(then, now);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return shortDate(iso);
}

/** Days left in the period including today: on the last day, 1. */
export function daysLeftInPeriod(periodEnd: string, now = new Date()): number {
  return Math.max(0, daysBetween(now, parseDay(periodEnd)) + 1);
}
