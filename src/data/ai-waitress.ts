import { useCallback, useEffect, useRef, useState } from 'react';

import { resolveWsUrl } from '@/api/client';

// Same wire protocol as aib_v2's AvatarHologram.tsx (WS /api/ai/pos/live) —
// see its MenuCard/DraftItem/DraftOrder/MissingOption interfaces. Kept as a
// parallel type definition rather than a shared package since the two apps
// don't share a build pipeline.
export type MenuCard = {
  id?: string;
  name?: string;
  price_baht?: number;
  image_url?: string;
  category?: string;
};

export type ResolvedItem = { id?: string; name?: string; unit_price_satang?: number } | null;

export type DraftItem = {
  item_hint?: string;
  quantity?: number;
  modifiers?: string[];
  resolved_item?: ResolvedItem;
};

export type MissingOption = {
  item_index?: number;
  item_name?: string;
  group_name?: string;
  selection_mode?: string;
  choices?: { name?: string; price_delta_baht?: number }[];
};

// Capped exponential backoff — retries forever rather than giving up, since
// this runs on an unattended kiosk with nobody there to hit "reload."
const RECONNECT_DELAYS_MS = [1000, 2000, 4000, 8000, 15000];

type State = {
  connected: boolean;
  thinking: boolean;
  replyText: string;
  cards: MenuCard[];
  draftItems: DraftItem[];
  missingOptions: MissingOption[];
  errorMessage: string;
  // Bumped on every order_committed — a UI can watch this to show a
  // confirmation screen without needing its own event-comparison logic.
  committedCount: number;
};

const INITIAL_STATE: State = {
  connected: false,
  thinking: false,
  replyText: '',
  cards: [],
  draftItems: [],
  missingOptions: [],
  errorMessage: '',
  committedCount: 0,
};

// Reconnecting WebSocket client for the real-time AI ordering session — the
// web version (aib_v2's AvatarHologram.tsx) has no reconnect at all: its
// ws.onclose just sets state to idle and gives up, so any network blip or
// backgrounded tab permanently kills the session until the page reloads.
// That's the actual root cause behind "AI Waitress ไม่เสถียร" on an
// unattended kiosk; the fix is this backoff loop, not switching platforms
// by itself.
export function useAiWaitress(deviceId: string, tableNo: string) {
  const [state, setState] = useState<State>(INITIAL_STATE);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttempt = useRef(0);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const destroyed = useRef(false);
  const replyBuf = useRef('');
  const tableNoRef = useRef(tableNo);
  // connectRef lets ws.onclose trigger a reconnect without a self-referential
  // forward-reference to `connect` inside its own useCallback body.
  const connectRef = useRef<() => void>(() => {});

  useEffect(() => {
    tableNoRef.current = tableNo;
  }, [tableNo]);

  const connect = useCallback(() => {
    if (destroyed.current) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket(
      resolveWsUrl(`/api/ai/pos/live?device_id=${encodeURIComponent(deviceId)}&confirm=tap`)
    );
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectAttempt.current = 0;
      setState((s) => ({ ...s, connected: true, errorMessage: '' }));
    };

    ws.onmessage = (e) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      const type = msg.type as string;
      if (type === 'ping') return; // server keepalive — no reply needed
      if (type === 'ui.directives.assistant_thinking') {
        replyBuf.current = '';
        setState((s) => ({ ...s, thinking: true, replyText: '', cards: [] }));
      } else if (type === 'ui.directives.assistant_token') {
        replyBuf.current += (msg.token as string) || '';
        setState((s) => ({ ...s, replyText: replyBuf.current }));
      } else if (type === 'ui.directives.assistant_done') {
        setState((s) => ({ ...s, thinking: false, replyText: replyBuf.current }));
      } else if (type === 'ui.directives.assistant_reply') {
        const text = (msg.message as string) || replyBuf.current;
        setState((s) => ({ ...s, thinking: false, replyText: text }));
      } else if (type === 'ui.directives.menu_cards') {
        const cards = Array.isArray(msg.cards) ? (msg.cards as MenuCard[]) : [];
        setState((s) => ({ ...s, cards }));
      } else if (type === 'ui.directives.confirm_order') {
        const draft = (msg.draft_order as { items?: DraftItem[] }) || {};
        const delta = Array.isArray(msg.new_items) && (msg.new_items as DraftItem[]).length
          ? (msg.new_items as DraftItem[])
          : null;
        const incoming = delta ?? (draft.items?.length ? draft.items : [draft as DraftItem]);
        setState((s) => {
          const next = s.draftItems.map((it) => ({ ...it }));
          for (const it of incoming) {
            if (!it?.resolved_item) continue; // hint-only, no real menu match — skip
            const qty = Number(it.quantity) || 1;
            const rid = it.resolved_item?.id;
            const idx = rid ? next.findIndex((x) => x.resolved_item?.id === rid) : -1;
            if (idx >= 0) next[idx] = { ...next[idx], quantity: (Number(next[idx].quantity) || 1) + qty };
            else next.push({ ...it, quantity: qty });
          }
          return { ...s, draftItems: next };
        });
      } else if (type === 'ui.directives.options_required') {
        // A confirm attempt can bounce back as this instead of order_committed
        // (e.g. a required modifier like spice level was never answered) — it's
        // a terminal reply just like assistant_reply, so thinking must clear or
        // the UI stays stuck on "thinking" forever with no visible feedback.
        const missing = Array.isArray(msg.missing) ? (msg.missing as MissingOption[]) : [];
        setState((s) => ({
          ...s,
          thinking: false,
          missingOptions: missing,
          replyText: (msg.message as string) || s.replyText,
        }));
      } else if (type === 'ui.directives.order_committed') {
        setState((s) => ({
          ...s,
          thinking: false,
          draftItems: [],
          cards: [],
          missingOptions: [],
          committedCount: s.committedCount + 1,
        }));
      } else if (type === 'ui.directives.menu_suggestions') {
        const suggestions = Array.isArray(msg.suggestions) ? (msg.suggestions as MenuCard[]) : [];
        setState((s) => ({
          ...s,
          thinking: false,
          cards: suggestions,
          replyText: (msg.message as string) || s.replyText,
        }));
      }
    };

    ws.onerror = () => {
      setState((s) => ({ ...s, errorMessage: 'เชื่อมต่อไม่ได้' }));
    };

    ws.onclose = () => {
      wsRef.current = null;
      setState((s) => ({ ...s, connected: false, thinking: false }));
      if (destroyed.current) return;
      const delay = RECONNECT_DELAYS_MS[Math.min(reconnectAttempt.current, RECONNECT_DELAYS_MS.length - 1)];
      reconnectAttempt.current += 1;
      reconnectTimer.current = setTimeout(() => connectRef.current(), delay);
    };
  }, [deviceId]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    destroyed.current = false;
    connect();
    return () => {
      destroyed.current = true;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [connect]);

  const sendMessage = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setState((s) => ({ ...s, errorMessage: 'ยังไม่ได้เชื่อมต่อ กำลังลองใหม่...' }));
      return;
    }
    setState((s) => ({ ...s, cards: [] }));
    ws.send(JSON.stringify({ type: 'user.message', text: trimmed, table_no: tableNoRef.current }));
  }, []);

  const orderCard = useCallback(
    (card: MenuCard) => {
      if (!card.name) return;
      sendMessage(`เอา${card.name} 1 ที่`);
    },
    [sendMessage]
  );

  const confirmDraft = useCallback((items: DraftItem[]) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || items.length === 0) return;
    setState((s) => ({ ...s, thinking: true }));
    ws.send(
      JSON.stringify({
        type: 'user.confirm_draft',
        draft: { items },
        confirm_id: `cf-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        table_no: tableNoRef.current,
      })
    );
  }, []);

  return {
    ...state,
    sendMessage,
    orderCard,
    confirmDraft,
  };
}
