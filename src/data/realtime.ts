import { useEffect, useRef } from 'react';

import { resolveWsUrl } from '@/api/client';

// aib_v2's WS /api/admin/events — Redis-pub/sub-backed, tenant-scoped.
// order_status_update fires on every kitchen/bar status PATCH; order_new
// fires when staff add a line to an open bill (see orders.py's add_order).
// Both are additive to the existing poll in kitchen.tsx/bar-monitor.tsx —
// this is a "wake up and refresh now" signal, not a replacement data source,
// so a dropped/never-connecting socket degrades to the old poll cadence
// rather than losing updates entirely.
export type AdminEvent =
  | { type: 'order_new'; bill_id?: string; table_no?: string; item_count?: number }
  | { type: 'order_status_update'; order_id?: string; bill_id?: string; status?: string }
  | { type: 'staff_call'; bill_id?: string; table_no?: string; total_baht?: number }
  | { type: string; [key: string]: unknown };

const INITIAL_RECONNECT_DELAY_MS = 1000;
const MAX_RECONNECT_DELAY_MS = 15000;

/**
 * Subscribes to the admin real-time event channel for the lifetime of the
 * calling component. Reconnects with capped exponential backoff on drop
 * (Wi-Fi hiccup, backend restart) — the server also sends its own {"type":
 * "ping"} heartbeat every 30s, which this ignores rather than treating as
 * an app-relevant event.
 */
export function useAdminEvents(onEvent: (event: AdminEvent) => void): void {
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectDelayMs = INITIAL_RECONNECT_DELAY_MS;
    let stopped = false;

    function connect() {
      ws = new WebSocket(resolveWsUrl('/api/admin/events'));

      ws.onopen = () => {
        reconnectDelayMs = INITIAL_RECONNECT_DELAY_MS; // healthy connection — reset backoff
      };

      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(String(e.data));
          if (!data || typeof data.type !== 'string') return;
          if (data.type === 'ping' || data.type === 'pong') return;
          onEventRef.current(data as AdminEvent);
        } catch {
          // Malformed frame — ignore, the poll fallback still covers this tick.
        }
      };

      ws.onclose = () => {
        if (stopped) return;
        reconnectTimer = setTimeout(connect, reconnectDelayMs);
        reconnectDelayMs = Math.min(reconnectDelayMs * 2, MAX_RECONNECT_DELAY_MS);
      };

      // onerror is always followed by onclose in both RN's and the browser's
      // WebSocket — reconnect logic lives in onclose only, not duplicated here.
      ws.onerror = () => {};
    }

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);
}
