import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { apiGet } from '@/api/client';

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

// Tax settings — Thailand VAT defaults to 7%, but rate/inclusive/visible are
// all staff-configurable since other locales or arrangements differ.
export const STORED_TAX_RATE_KEY = 'pos-tax-rate-percent';
export const STORED_TAX_INCLUSIVE_KEY = 'pos-tax-inclusive';
export const STORED_TAX_VISIBLE_KEY = 'pos-tax-visible';

let taxRatePercent = 7;
let taxInclusive = false; // false = added on top of subtotal; true = already baked into item prices
let taxVisible = true; // whether the order summary shows a separate tax line

export function useTaxRatePercent(): number {
  return useSyncExternalStore(subscribe, () => taxRatePercent);
}

export function useTaxInclusive(): boolean {
  return useSyncExternalStore(subscribe, () => taxInclusive);
}

export function useTaxVisible(): boolean {
  return useSyncExternalStore(subscribe, () => taxVisible);
}

export async function setTaxRatePercent(percent: number): Promise<void> {
  if (!Number.isFinite(percent) || percent < 0) return;
  taxRatePercent = percent;
  listeners.forEach((listener) => listener());
  try {
    await AsyncStorage.setItem(STORED_TAX_RATE_KEY, String(percent));
  } catch {
    // Ignore storage write failures; the in-memory change still applies.
  }
}

export async function setTaxInclusive(inclusive: boolean): Promise<void> {
  taxInclusive = inclusive;
  listeners.forEach((listener) => listener());
  try {
    await AsyncStorage.setItem(STORED_TAX_INCLUSIVE_KEY, inclusive ? '1' : '0');
  } catch {
    // Ignore storage write failures; the in-memory change still applies.
  }
}

export async function setTaxVisible(visible: boolean): Promise<void> {
  taxVisible = visible;
  listeners.forEach((listener) => listener());
  try {
    await AsyncStorage.setItem(STORED_TAX_VISIBLE_KEY, visible ? '1' : '0');
  } catch {
    // Ignore storage write failures; the in-memory change still applies.
  }
}

export async function loadStoredTaxSettings(): Promise<void> {
  try {
    const [storedRate, storedInclusive, storedVisible] = await Promise.all([
      AsyncStorage.getItem(STORED_TAX_RATE_KEY),
      AsyncStorage.getItem(STORED_TAX_INCLUSIVE_KEY),
      AsyncStorage.getItem(STORED_TAX_VISIBLE_KEY),
    ]);
    let changed = false;
    const rate = storedRate == null ? NaN : parseFloat(storedRate);
    if (!Number.isNaN(rate) && rate !== taxRatePercent) {
      taxRatePercent = rate;
      changed = true;
    }
    if (storedInclusive != null && (storedInclusive === '1') !== taxInclusive) {
      taxInclusive = storedInclusive === '1';
      changed = true;
    }
    if (storedVisible != null && (storedVisible === '1') !== taxVisible) {
      taxVisible = storedVisible === '1';
      changed = true;
    }
    if (changed) listeners.forEach((listener) => listener());
  } catch {
    // Ignore storage read failures and keep the defaults.
  }
}

export type RestaurantInfo = {
  slug: string;
  name: string;
  plan: string;
};

export function getRestaurantInfo(): Promise<RestaurantInfo> {
  return apiGet<RestaurantInfo>('/api/settings/restaurant-info');
}
