/** Calendar months as "2026-12". Pure, unit-tested. */
import { parseDay, toDayString } from './format';

export type Month = string;

const names = [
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

export function monthOf(date: Date): Month {
  return toDayString(date).slice(0, 7);
}

export function shiftMonth(month: Month, by: number): Month {
  const first = parseDay(`${month}-01`);
  return monthOf(new Date(first.getFullYear(), first.getMonth() + by, 1));
}

/** First and last day, both included. */
export function monthBounds(month: Month): { from: string; to: string } {
  const first = parseDay(`${month}-01`);
  return {
    from: toDayString(first),
    to: toDayString(new Date(first.getFullYear(), first.getMonth() + 1, 0)),
  };
}

export function monthName(month: Month): string {
  return names[Number(month.slice(5, 7)) - 1];
}

/** "December 2026". */
export function monthLabel(month: Month): string {
  return `${monthName(month)} ${month.slice(0, 4)}`;
}

/** Every month from `last` back to `first`, newest first. Always includes `last`. */
export function monthsBack(first: Month, last: Month): Month[] {
  const out = [last];
  while (out[out.length - 1] > first) out.push(shiftMonth(out[out.length - 1], -1));
  return out;
}
