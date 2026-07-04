import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

// Display-only preference: amounts are always baht in the data/API — this
// just picks which symbol the UI prints in front of them.
export const STORED_CURRENCY_KEY = 'pos-currency';

export type CurrencySymbol = '฿' | '$';

let currencySymbol: CurrencySymbol = '฿';
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reactive currency symbol — components using this re-render on change. */
export function useCurrency(): CurrencySymbol {
  return useSyncExternalStore(subscribe, () => currencySymbol);
}

/**
 * Reactive money formatter, e.g. money(50) → "฿50.00". Must be a hook (not a
 * plain module function): React Compiler caches JSX by visible dependencies,
 * so the symbol has to flow through the hook for price text to invalidate.
 */
export function useMoney(): (amount: number) => string {
  const symbol = useCurrency();
  return (amount: number) => `${symbol}${amount.toFixed(2)}`;
}

export async function setCurrency(symbol: CurrencySymbol): Promise<void> {
  currencySymbol = symbol;
  listeners.forEach((listener) => listener());
  try {
    await AsyncStorage.setItem(STORED_CURRENCY_KEY, symbol);
  } catch {
    // Ignore storage write failures; the in-memory change still applies.
  }
}

/** Async restore of the persisted choice — call after mount, never block startup. */
export async function loadStoredCurrency(): Promise<void> {
  try {
    const stored = await AsyncStorage.getItem(STORED_CURRENCY_KEY);
    if ((stored === '฿' || stored === '$') && stored !== currencySymbol) {
      currencySymbol = stored;
      listeners.forEach((listener) => listener());
    }
  } catch {
    // Ignore storage read failures and keep the default.
  }
}
