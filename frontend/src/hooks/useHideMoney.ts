import { useSyncExternalStore } from 'react';
import { formatINR } from '../types';

/** "Hide amounts" switch for the Dashboard. Kept on this device (localStorage) so it survives reloads. */
const KEY = 'myposs_hide_money';
const listeners = new Set<() => void>();

// Hidden by default: only an explicit "show" ('0') reveals the amounts.
const read = () => localStorage.getItem(KEY) !== '0';

export function setHideMoney(hidden: boolean) {
  localStorage.setItem(KEY, hidden ? '1' : '0');
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether amounts are hidden, plus a formatter that shows "₹ ••••" instead of the amount while hidden. */
export function useHideMoney() {
  const hidden = useSyncExternalStore(subscribe, read, () => true);
  const money = (paise: number) => (hidden ? '₹ ••••' : formatINR(paise));
  return { hidden, money };
}
