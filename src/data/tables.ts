import { apiDelete, apiGet, apiPatch, apiPost } from '@/api/client';

// Real table/zone roster — GET/POST/PATCH/DELETE /api/menu/tables(/{id}),
// tenant-authed. Replaces the hardcoded zone fixture aib_v2's own web
// Dashboard used to keep in localStorage only.
export type RestaurantTable = {
  id: string;
  zone: string;
  label: string;
  display_order: number;
};

export function listTables(): Promise<RestaurantTable[]> {
  return apiGet<RestaurantTable[]>('/api/menu/tables');
}

export function createTable(input: {
  zone: string;
  label: string;
  display_order?: number;
}): Promise<{ id: string }> {
  return apiPost('/api/menu/tables', input);
}

export function updateTable(
  id: string,
  input: { zone?: string; label?: string; display_order?: number }
): Promise<{ ok: boolean }> {
  return apiPatch(`/api/menu/tables/${id}`, input);
}

export function deleteTable(id: string): Promise<{ ok: boolean }> {
  return apiDelete(`/api/menu/tables/${id}`);
}
