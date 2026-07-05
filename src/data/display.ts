import { apiGet } from '@/api/client';

// aib_v2's GET /api/display/current is a polling fallback for its WebSocket
// customer-display channel — it derives "current" from the most recently
// opened bill restaurant-wide (not scoped to a specific table), same
// limitation aib_v2's own CustomerDisplay.tsx lives with. Polling this is
// enough; the WebSocket push channel is a further-out upgrade, not needed
// for a single-screen kiosk use case.
export type DisplayOrderItem = {
  name: string;
  qty: number;
  price: number; // satang
};

export type CurrentDisplayOrder = {
  bill_id: string | null;
  tableNo?: string;
  total?: number; // satang
  items?: DisplayOrderItem[];
};

export function fetchCurrentDisplayOrder(): Promise<CurrentDisplayOrder> {
  return apiGet<CurrentDisplayOrder>('/api/display/current');
}
