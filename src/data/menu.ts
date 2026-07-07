import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { apiDelete, apiGet, apiPatch, apiPost } from '@/api/client';

export type MenuItem = {
  id: string;
  name: string;
  name_th: string;
  price: number;
  category: string;
  extra_categories: string[];
  available: boolean;
  description: string;
  description_th: string;
  image_url: string;
  route: string;
  options: unknown[];
  stock: number | null;
  notes: string;
  tags: string[];
  promo_discount: { type: string; value: number } | null;
};

export type MenuCategory = {
  id: string;
  name: string;
  route: string;
  display_order: number;
  item_count: number;
};

// Wire shape for aib_v2's menu_options.py option groups — the canonical
// single/multi model, not the client-only 'quantity' convention that
// data/menu-options.ts layers on top for display purposes. Editing UI should
// read/write this raw shape so a "1"/"3"/"5" quantity group round-trips
// exactly as staff configured it.
export type OptionItemInput = {
  item_id?: string;
  name: string;
  price_delta: number;
};

export type OptionGroupInput = {
  group_id?: string;
  group_name: string;
  selection_mode: 'single' | 'multi';
  max_select: number | null;
  required: boolean;
  items: OptionItemInput[];
};

export type OptionTemplate = {
  id: string;
  name: string;
  options: OptionGroupInput[];
};

export type MenuItemInput = {
  name: string;
  name_th?: string;
  price: number;
  category?: string;
  extra_categories?: string[];
  available?: boolean;
  description?: string;
  description_th?: string;
  image_url?: string;
  options?: OptionGroupInput[];
  stock?: number | null;
  notes?: string;
  tags?: string[];
  promo_discount?: { type: string; value: number } | null;
};

// Offline resilience: the menu rarely changes minute-to-minute, so a stale
// cached copy is far better than a hard failure when the tablet's Wi-Fi
// drops mid-shift. Cache-then-fallback, not cache-first — a live fetch
// always wins when the network is up, so staff never act on stale prices
// on purpose.
const MENU_CACHE_KEY = 'pos-menu-cache-v1';
const CATEGORIES_CACHE_KEY = 'pos-categories-cache-v1';

let isOffline = false;
const offlineListeners = new Set<() => void>();

function setOffline(value: boolean) {
  if (isOffline === value) return;
  isOffline = value;
  offlineListeners.forEach((l) => l());
}

/** True once a fetch has fallen back to the cached menu/categories. */
export function useMenuOffline(): boolean {
  return useSyncExternalStore(
    (listener) => {
      offlineListeners.add(listener);
      return () => offlineListeners.delete(listener);
    },
    () => isOffline
  );
}

async function cacheThenFallback<T>(
  cacheKey: string,
  fetcher: () => Promise<T>
): Promise<T> {
  try {
    const data = await fetcher();
    setOffline(false);
    AsyncStorage.setItem(cacheKey, JSON.stringify(data)).catch(() => {});
    return data;
  } catch (err) {
    const cached = await AsyncStorage.getItem(cacheKey);
    if (cached) {
      setOffline(true);
      return JSON.parse(cached) as T;
    }
    throw err;
  }
}

export function fetchMenu(): Promise<MenuItem[]> {
  return cacheThenFallback(MENU_CACHE_KEY, () => apiGet<MenuItem[]>('/api/menu'));
}

export function fetchCategories(): Promise<MenuCategory[]> {
  return cacheThenFallback(CATEGORIES_CACHE_KEY, () => apiGet<MenuCategory[]>('/api/menu/categories'));
}

export function createMenuItem(input: MenuItemInput): Promise<MenuItem> {
  return apiPost<MenuItem>('/api/menu', input);
}

export function patchMenuItem(itemId: string, changes: Partial<MenuItemInput>): Promise<MenuItem> {
  return apiPatch<MenuItem>(`/api/menu/${itemId}`, changes);
}

export function deleteMenuItem(itemId: string): Promise<{ ok: boolean }> {
  return apiDelete<{ ok: boolean }>(`/api/menu/${itemId}`);
}

export function renameCategory(categoryId: string, name: string): Promise<{ ok: boolean }> {
  return apiPatch<{ ok: boolean }>(`/api/menu/categories/${categoryId}`, { name });
}

// 409s (via apiDelete's thrown Error) if the category still has menu items —
// the caller should surface that message directly rather than treat it as a
// generic failure; the item_count already shown per category is the hint to
// move/delete those items first.
export function deleteCategory(categoryId: string): Promise<{ ok: boolean }> {
  return apiDelete<{ ok: boolean }>(`/api/menu/categories/${categoryId}`);
}

export type CategoryRoute = 'kitchen' | 'bar' | 'both';

export function setCategoryRoute(
  categoryId: string,
  route: CategoryRoute
): Promise<{ ok: boolean; category_id: string; route: string; items_updated: number }> {
  return apiPatch(`/api/menu/categories/${categoryId}/route`, { route });
}

export function listOptionTemplates(): Promise<OptionTemplate[]> {
  return apiGet<OptionTemplate[]>('/api/menu/option-templates');
}

export function createOptionTemplate(name: string, options: OptionGroupInput[]): Promise<OptionTemplate> {
  return apiPost<OptionTemplate>('/api/menu/option-templates', { name, options });
}

export function updateOptionTemplate(
  templateId: string,
  name: string,
  options: OptionGroupInput[]
): Promise<OptionTemplate> {
  return apiPatch<OptionTemplate>(`/api/menu/option-templates/${templateId}`, { name, options });
}

export function deleteOptionTemplate(templateId: string): Promise<{ ok: boolean }> {
  return apiDelete<{ ok: boolean }>(`/api/menu/option-templates/${templateId}`);
}

export function mergeOptionTemplate(
  templateId: string,
  currentOptions: OptionGroupInput[]
): Promise<{ options: OptionGroupInput[] }> {
  return apiPost(`/api/menu/option-templates/${templateId}/merge`, { current_options: currentOptions });
}
