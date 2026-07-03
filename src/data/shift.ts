import { apiGet, apiPost } from '@/api/client';

// Cash fields are satang (integer), same as the bill/order API.
export type Shift = {
  id: string;
  opened_at: string;
  opened_by: string;
  opening_cash: number;
  status: string;
};

export function getCurrentShift(): Promise<Shift | null> {
  return apiGet<Shift | null>('/api/shifts/current');
}

export function openShift(openedBy: string, openingCashSatang: number): Promise<Shift> {
  return apiPost<Shift>('/api/shifts/open', {
    opened_by: openedBy,
    opening_cash: openingCashSatang,
  });
}
