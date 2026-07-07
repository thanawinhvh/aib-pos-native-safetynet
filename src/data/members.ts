import { apiGet, apiPatch, apiPost } from '@/api/client';

// Mirrors the backend's _REDEEM_BAHT_PER_POINT (bills.py) — used here only
// to preview the discount and clamp the input client-side; the backend is
// still the source of truth for the real deduction.
export const REDEEM_BAHT_PER_POINT = 1;

export type Member = {
  id: string;
  phone: string;
  name: string;
  points_balance: number;
  created_at: string;
};

// No `search` → full roster (member-manage.tsx); with `search` → phone/name
// substring match (the order-time "find a member" lookup).
export function listMembers(search?: string): Promise<Member[]> {
  const query = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return apiGet<Member[]>(`/api/members${query}`);
}

export function createMember(input: { phone: string; name: string }): Promise<Member> {
  return apiPost<Member>('/api/members', input);
}

export function updateMember(
  id: string,
  input: { phone?: string; name?: string }
): Promise<{ ok: boolean }> {
  return apiPatch<{ ok: boolean }>(`/api/members/${id}`, input);
}

export type MemberTransaction = {
  id: string;
  bill_id: string | null;
  delta: number;
  reason: 'earn' | 'redeem' | 'adjust';
  created_at: string;
};

export function getMemberTransactions(id: string): Promise<MemberTransaction[]> {
  return apiGet<MemberTransaction[]>(`/api/members/${id}/transactions`);
}
