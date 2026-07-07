import { apiGet, apiPatch, apiPost } from '@/api/client';

export type OrderLine = {
  id: string;
  name: string;
  unitPrice: number;
  qty: number;
  modifiers: string[];
};

// Thailand VAT default — actual rate/inclusive mode are staff-configurable
// in Settings (see data/settings.ts) and passed in here, not read globally.
export const DEFAULT_TAX_RATE = 0.07;

function toCents(dollars: number): number {
  return Math.round(dollars * 100);
}

export function lineTotal(unitPrice: number, qty: number): number {
  return (toCents(unitPrice) * qty) / 100;
}

export function computeTotals(
  lines: OrderLine[],
  taxRate: number = DEFAULT_TAX_RATE,
  taxInclusive: boolean = false
): {
  subtotal: number;
  tax: number;
  total: number;
} {
  const lineTotalCents = lines.reduce((sum, line) => sum + toCents(line.unitPrice) * line.qty, 0);

  if (taxInclusive) {
    // Line prices already include tax — back it out of the total instead of adding on top.
    const subtotalCents = Math.round(lineTotalCents / (1 + taxRate));
    return {
      subtotal: subtotalCents / 100,
      tax: (lineTotalCents - subtotalCents) / 100,
      total: lineTotalCents / 100,
    };
  }

  const taxCents = Math.round(lineTotalCents * taxRate);
  return {
    subtotal: lineTotalCents / 100,
    tax: taxCents / 100,
    total: (lineTotalCents + taxCents) / 100,
  };
}

// ── aib_v2 order/bill API — prices below are satang (integer), not baht ────

export type OpenBillResponse = {
  ok: boolean;
  bill: {
    bill_id: string;
    table: string;
    customer_name: string;
    total: number;
    member_id?: string | null;
    reused?: boolean;
  };
};

export function openBill(
  tableNo: string,
  opts?: { memberId?: string | null; customerName?: string }
): Promise<OpenBillResponse> {
  return apiPost<OpenBillResponse>('/api/bills', {
    table_no: tableNo,
    customer_name: opts?.customerName ?? '',
    member_id: opts?.memberId ?? null,
  });
}

// Adds to whatever discount is already on the bill, funded by deducting
// points from the member's balance — the member must already be attached
// to this bill via openBill's memberId param.
export function redeemPoints(
  billId: string,
  memberId: string,
  points: number
): Promise<{ ok: boolean; subtotal: number; discount: number; total: number; member_points_balance: number }> {
  return apiPost(`/api/bills/${billId}/redeem-points`, { member_id: memberId, points });
}

export type AddOrderItemResponse = { ok: boolean; order_id: string; bill_id: string };

export function addOrderItem(
  billId: string,
  item: { item_name: string; quantity: number; unit_price: number; notes?: string }
): Promise<AddOrderItemResponse> {
  return apiPost<AddOrderItemResponse>('/api/orders', { bill_id: billId, route: 'kitchen', ...item });
}

export type PayBillResponse = {
  ok: boolean;
  bill: {
    bill_id: string;
    table: string;
    total: number;
    customer_name: string;
    method: string;
    member_id?: string | null;
  };
};

export type BillSummary = {
  id: string;
  table_no: string;
  status: string;
  total: number;
  created_at: string;
};

export function listBills(): Promise<BillSummary[]> {
  return apiGet<BillSummary[]>('/api/bills');
}

export type OrderRow = {
  id: string;
  bill_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  status: string;
  notes: string;
};

export function listOrders(billId: string): Promise<OrderRow[]> {
  return apiGet<OrderRow[]>(`/api/orders?bill_id=${billId}`);
}

// No bill_id → today's orders across every bill (kitchen/bar-wide), used for
// live counts like "how many are still pending right now."
export function listOrdersToday(): Promise<OrderRow[]> {
  return apiGet<OrderRow[]>('/api/orders');
}

// Absolute quantity — the backend adjusts the bill total by the delta itself.
// quantity 0 voids the line server-side.
export function setOrderQuantity(orderId: string, quantity: number): Promise<unknown> {
  return apiPatch(`/api/orders/${orderId}/quantity`, { quantity });
}

export function voidOrder(orderId: string): Promise<unknown> {
  return apiPost(`/api/orders/${orderId}/void`, {});
}

export type PaymentMethod = 'cash' | 'credit_card' | 'promptpay';

export function payBill(
  billId: string,
  amountSatang: number,
  method: PaymentMethod
): Promise<PayBillResponse> {
  return apiPost<PayBillResponse>(`/api/bills/${billId}/pay`, { method, amount: amountSatang });
}

export function printReceipt(billId: string): Promise<unknown> {
  return apiPost(`/api/printer/receipt/${billId}`, {});
}

export type PromptPayQr = {
  bill_id: string;
  table: string;
  amount_baht: number;
  promptpay_id: string;
  qr_payload: string;
  qr_png_base64: string;
  qr_data_uri: string;
};

// 422s (via apiGet's thrown Error) if the restaurant has no promptpay_id
// configured — the payment modal should fall back to the plain method
// selector in that case rather than blocking cash/card payment.
export function fetchPromptPayQr(billId: string): Promise<PromptPayQr> {
  return apiGet<PromptPayQr>(`/api/payments/qr/${billId}`);
}
