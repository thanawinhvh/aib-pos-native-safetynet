import { apiGet, apiPost } from '@/api/client';

export type BuffetPackage = {
  id: string;
  name: string;
  price_per_head: number; // satang
  duration_minutes: number;
  drinks_included: boolean;
  description: string;
  color: string;
  active: boolean;
  included_category_ids: string[];
};

export type BuffetPackageInput = {
  name: string;
  price_per_head: number; // satang
  duration_minutes?: number;
  drinks_included?: boolean;
  description?: string;
  color?: string;
  active?: boolean;
  included_category_ids?: string[];
};

export type BuffetSessionStatus = 'active' | 'expired' | 'closed';

export type BuffetSession = {
  id: string;
  bill_id: string;
  package_id: string;
  adults: number;
  children: number;
  seniors: number;
  start_at: string;
  end_at: string;
  status: BuffetSessionStatus;
  rounds_count: number;
  last_round_at: string | null;
  total_satang: number;
  remaining_seconds: number;
};

export function listBuffetPackages(): Promise<BuffetPackage[]> {
  return apiGet<BuffetPackage[]>('/api/buffet/packages');
}

export function createBuffetPackage(input: BuffetPackageInput): Promise<BuffetPackage> {
  return apiPost<BuffetPackage>('/api/buffet/packages', input);
}

export function startBuffetSession(input: {
  bill_id: string;
  package_id: string;
  adults: number;
  children?: number;
  seniors?: number;
}): Promise<BuffetSession> {
  return apiPost<BuffetSession>('/api/buffet/sessions/start', input);
}

// 404s (via apiGet's thrown Error) when the bill has no buffet session —
// callers should catch and treat that as "not a buffet table."
export function getBuffetSessionByBill(billId: string): Promise<BuffetSession> {
  return apiGet<BuffetSession>(`/api/buffet/sessions/${billId}`);
}

export function submitBuffetRound(billId: string, itemsCount: number): Promise<{ ok: boolean }> {
  return apiPost<{ ok: boolean }>(`/api/buffet/sessions/${billId}/round`, { items_count: itemsCount });
}
