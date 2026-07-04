import { apiGet, apiPost } from '@/api/client';

// Cash fields are satang (integer), same as the bill/order API.
export type Shift = {
  id: string;
  opened_at: string;
  opened_by: string;
  opening_cash: number;
  status: string;
  closed_at: string | null;
  closed_by: string | null;
  cash_sales: number;
  other_sales: number;
  total_sales: number;
  expected_cash: number;
  counted_cash: number | null;
  variance: number | null;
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

// print_mode only affects the (best-effort, bridge-dependent) printed receipt
// format, not this screen — hardcode 'brief' rather than surface a toggle.
export function closeShift(closedBy: string, countedCashSatang: number, notes = ''): Promise<Shift> {
  return apiPost<Shift>('/api/shifts/close', {
    closed_by: closedBy,
    counted_cash: countedCashSatang,
    notes,
    print_mode: 'brief',
  });
}
