import { apiGet } from '@/api/client';

export type DeliveryOrderStatus = 'open' | 'accepted' | 'out_for_delivery' | 'delivered';

export type DeliveryOrder = {
  id: string;
  customer_name: string;
  customer_phone: string;
  status: DeliveryOrderStatus;
  total_baht: number;
  address: string;
  lat: number | null;
  lng: number | null;
  rider_id: string | null;
  delivered_at: string | null;
  created_at: string;
};

export type RiderStatus = {
  id: string;
  name: string;
  online: boolean;
  lat: number | null;
  lng: number | null;
  delivered_today: number;
};

// Delivery orders are bills with order_type='delivery' — last 24h, sorted
// open -> accepted -> out_for_delivery -> delivered by the backend already.
export function listDeliveryOrders(): Promise<DeliveryOrder[]> {
  return apiGet<DeliveryOrder[]>('/api/delivery');
}

// Riders are staff with role='rider'; online means a GPS ping landed in the
// last 60s (Redis TTL on the backend), not a manual online/offline toggle.
export function listRiders(): Promise<RiderStatus[]> {
  return apiGet<RiderStatus[]>('/api/delivery/riders');
}
