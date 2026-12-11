/**
 * The month shown in Transactions: "2026-12", or 'all'. Shared by the screen and the picker, and
 * forgotten when the app closes, so it always opens on this month.
 */
import { useSyncExternalStore } from 'react';

import { type Month, monthOf } from '@/lib/month';

export type Shown = Month | 'all';

/** Null = this month, so it follows along if the month changes while the app is open. */
let chosen: Shown | null = null;
const listeners = new Set<() => void>();

const thisMonth = () => monthOf(new Date());
const read = (): Shown => chosen ?? thisMonth();

export function showMonth(month: Shown) {
  chosen = month === thisMonth() ? null : month;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

export function useShownMonth(): Shown {
  return useSyncExternalStore(subscribe, read);
}
