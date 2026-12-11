/**
 * Which month each list of transactions is showing: "2026-12", or 'all'. Every list has its own
 * ("transactions", "home", "pocket:<id>"…), starts on this month, and forgets when the app closes.
 */
import { useEffect, useSyncExternalStore } from 'react';

import { type Month, monthOf, shiftMonth } from '@/lib/month';

export type Shown = Month | 'all';

/** A list that isn't here is on this month, so it follows along when the month changes. */
const chosen = new Map<string, Shown>();
const listeners = new Set<() => void>();

const thisMonth = () => monthOf(new Date());

export function showMonth(scope: string, month: Shown) {
  if (month === thisMonth()) chosen.delete(scope);
  else chosen.set(scope, month);
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

export function useShownMonth(scope: string): Shown {
  return useSyncExternalStore(subscribe, () => chosen.get(scope) ?? thisMonth());
}

/** For screens opened and closed, like a pocket: next time, start on this month again. */
export function useForgetMonth(scope: string) {
  useEffect(
    () => () => {
      chosen.delete(scope);
    },
    [scope],
  );
}

/** The month to filter by (null = all time), and the one before it if there's anything there. */
export function monthFilter(
  shown: Shown,
  first: Month,
): { month: Month | null; earlier: Month | null } {
  const month = shown === 'all' ? null : shown;
  return { month, earlier: month && month > first ? shiftMonth(month, -1) : null };
}
