/** Which parts of Home the user wants. Kept on the phone: it's a preference, not data. */
import 'expo-sqlite/localStorage/install';

import { useSyncExternalStore } from 'react';

export const HOME_SECTIONS = [
  { id: 'balance', label: 'Total balance' },
  { id: 'cards', label: 'Account cards' },
  { id: 'spent', label: 'What you’ve spent' },
  { id: 'pockets', label: 'Pockets' },
  { id: 'savings', label: 'Savings' },
  { id: 'recent', label: 'Recent transactions' },
] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number]['id'];

const KEY = 'home-hidden-sections';
const listeners = new Set<() => void>();

function subscribe(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
/** Hidden sections as one comma-separated string, so it compares equal when nothing changed. */
const read = () => localStorage.getItem(KEY) ?? '';

export function setSectionShown(id: HomeSection, shown: boolean) {
  const hidden = new Set(read().split(',').filter(Boolean));
  if (shown) hidden.delete(id);
  else hidden.add(id);
  localStorage.setItem(KEY, [...hidden].join(','));
  listeners.forEach((l) => l());
}

export function useShownSections(): (id: HomeSection) => boolean {
  const hidden = useSyncExternalStore(subscribe, read).split(',');
  return (id) => !hidden.includes(id);
}
