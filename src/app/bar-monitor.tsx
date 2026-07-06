import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { apiGet, apiPatch, apiPost } from '@/api/client';
import { PosColors } from '@/constants/theme';
import { useAdminEvents } from '@/data/realtime';

const POLL_INTERVAL_MS = 10000;

type IconProps = { size?: number; color?: string };

function ArrowLeftIcon({ size = 22, color = PosColors.text }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M19 12H5M5 12L11 6M5 12L11 18"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function EyeIcon({ size = 18, color = PosColors.text }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2 12C3.8 7.5 7.6 4.5 12 4.5C16.4 4.5 20.2 7.5 22 12C20.2 16.5 16.4 19.5 12 19.5C7.6 19.5 3.8 16.5 2 12Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path
        d="M12 15C13.7 15 15 13.7 15 12C15 10.3 13.7 9 12 9C10.3 9 9 10.3 9 12C9 13.7 10.3 15 12 15Z"
        stroke={color}
        strokeWidth={1.8}
      />
    </Svg>
  );
}

function CheckAllIcon({ size = 18, color = PosColors.background }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2 12.5L7 17.5L14 8"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M11 12.5L15 16.5L22 6.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// ── aib_v2 orders API — GET /api/orders row shape (today's orders, joined) ──
type BarOrderRow = {
  id: string;
  bill_id: string;
  table_no: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  route: string;
  status: OrderStatus;
  notes: string;
  options: unknown[];
  created_at: string;
};

type OrderStatus = 'pending' | 'cooking' | 'ready' | 'served';

const STATUS_FLOW: Record<OrderStatus, OrderStatus> = {
  pending: 'cooking',
  cooking: 'ready',
  ready: 'served',
  served: 'served',
};

type Ticket = {
  billId: string;
  tableNo: string;
  createdAt: string;
  lines: BarOrderRow[];
};

function groupIntoTickets(rows: BarOrderRow[]): Ticket[] {
  const byBill = new Map<string, BarOrderRow[]>();
  for (const row of rows) {
    const existing = byBill.get(row.bill_id);
    if (existing) existing.push(row);
    else byBill.set(row.bill_id, [row]);
  }
  const tickets: Ticket[] = [];
  for (const [billId, lines] of byBill) {
    const sorted = [...lines].sort((a, b) => a.created_at.localeCompare(b.created_at));
    tickets.push({ billId, tableNo: sorted[0].table_no, createdAt: sorted[0].created_at, lines: sorted });
  }
  tickets.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return tickets;
}

function statusColor(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return PosColors.textSecondary;
    case 'cooking':
      return PosColors.purple;
    case 'ready':
      return PosColors.green;
    case 'served':
      return PosColors.textMuted;
  }
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function BarMonitorScreen() {
  const { t } = useTranslation();
  const [orders, setOrders] = useState<BarOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [showServed, setShowServed] = useState(false);

  const load = useCallback(async (silent: boolean) => {
    if (!silent) setLoading(true);
    setError(false);
    try {
      const rows = await apiGet<BarOrderRow[]>('/api/orders');
      setOrders(rows.filter((row) => row.route === 'bar'));
    } catch {
      setError(true);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    load(false);
    const interval = setInterval(() => {
      if (!cancelled) load(true);
    }, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [load, reloadToken]);

  // Real-time nudge on top of the poll above: a fresh line fired or a status
  // changed elsewhere (e.g. kitchen screen) refreshes this ticket board
  // instantly instead of waiting up to POLL_INTERVAL_MS. The poll keeps
  // running regardless, so a dropped socket just falls back to the old
  // cadence.
  useAdminEvents((event) => {
    if (event.type === 'order_new' || event.type === 'order_status_update') {
      load(true);
    }
  });

  const tickets = useMemo(() => groupIntoTickets(orders), [orders]);
  const visibleTickets = useMemo(
    () => (showServed ? tickets : tickets.filter((tk) => tk.lines.some((l) => l.status !== 'served'))),
    [tickets, showServed]
  );

  const advanceStatus = async (row: BarOrderRow) => {
    const next = STATUS_FLOW[row.status];
    if (next === row.status) return;
    // Optimistic update — bar tablet needs instant feedback, poll will
    // reconcile with the server on the next tick either way.
    setOrders((current) =>
      current.map((o) => (o.id === row.id ? { ...o, status: next } : o))
    );
    try {
      await apiPatch(`/api/orders/${row.id}/status`, { status: next });
    } catch {
      Alert.alert(t('alerts.errorTitle'), t('barMonitor.statusUpdateFailed'));
      load(true);
    }
  };

  const serveAll = async (ticket: Ticket) => {
    try {
      await apiPost(`/api/orders/bill/${ticket.billId}/serve`, {});
      await load(true);
    } catch {
      Alert.alert(t('alerts.errorTitle'), t('barMonitor.serveAllFailed'));
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('barMonitor.back')}
          onPress={() => router.back()}
          style={styles.backButton}>
          <ArrowLeftIcon />
        </Pressable>
        <Text style={styles.title}>{t('barMonitor.title')}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('barMonitor.toggleShowServed')}
          onPress={() => setShowServed((v) => !v)}
          style={[styles.showServedButton, showServed && styles.showServedButtonActive]}>
          <EyeIcon size={16} color={showServed ? PosColors.background : PosColors.text} />
          <Text style={[styles.showServedText, showServed && styles.showServedTextActive]}>
            {t('barMonitor.showServed')}
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('barMonitor.loading')}</Text>
        </View>
      ) : error ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('barMonitor.loadError')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setReloadToken((n) => n + 1)}
            style={styles.retryButton}>
            <Text style={styles.retryButtonText}>{t('barMonitor.retry')}</Text>
          </Pressable>
        </View>
      ) : visibleTickets.length === 0 ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('barMonitor.empty')}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.grid}>
          {visibleTickets.map((ticket) => {
            const allServed = ticket.lines.every((l) => l.status === 'served');
            return (
              <View key={ticket.billId} style={[styles.ticket, allServed && styles.ticketServed]}>
                <View style={styles.ticketHeader}>
                  <Text style={styles.ticketTable}>{t('barMonitor.table', { n: ticket.tableNo })}</Text>
                  <Text style={styles.ticketTime}>{formatTime(ticket.createdAt)}</Text>
                </View>

                <View style={styles.ticketLines}>
                  {ticket.lines.map((line) => (
                    <Pressable
                      key={line.id}
                      accessibilityRole="button"
                      accessibilityLabel={t('barMonitor.advanceStatus', { name: line.item_name })}
                      disabled={line.status === 'served'}
                      onPress={() => advanceStatus(line)}
                      style={styles.line}>
                      <View style={styles.lineTextGroup}>
                        <Text
                          style={[
                            styles.lineText,
                            line.status === 'served' && styles.lineTextServed,
                          ]}>
                          {line.quantity}x {line.item_name}
                        </Text>
                        {!!line.notes && <Text style={styles.lineNotes}>{line.notes}</Text>}
                      </View>
                      <View style={[styles.statusChip, { borderColor: statusColor(line.status) }]}>
                        <Text style={[styles.statusChipText, { color: statusColor(line.status) }]}>
                          {t(`barMonitor.status.${line.status}`)}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('barMonitor.serveAll')}
                  disabled={allServed}
                  onPress={() => serveAll(ticket)}
                  style={[styles.serveAllButton, allServed && styles.serveAllButtonDisabled]}>
                  <CheckAllIcon />
                  <Text style={styles.serveAllText}>{t('barMonitor.serveAll')}</Text>
                </Pressable>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const TICKET_WIDTH = 340;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PosColors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 16,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    color: PosColors.text,
    fontSize: 28,
    fontWeight: '800',
  },
  showServedButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  showServedButtonActive: {
    backgroundColor: PosColors.text,
    borderColor: PosColors.text,
  },
  showServedText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  showServedTextActive: {
    color: PosColors.background,
  },
  centerMessage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  messageText: {
    color: PosColors.textSecondary,
    fontSize: 18,
  },
  retryButton: {
    backgroundColor: PosColors.purple,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryButtonText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 20,
    padding: 24,
  },
  ticket: {
    width: TICKET_WIDTH,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 20,
    padding: 18,
    gap: 14,
  },
  ticketServed: {
    opacity: 0.55,
  },
  ticketHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: PosColors.border,
    paddingBottom: 12,
  },
  ticketTable: {
    color: PosColors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  ticketTime: {
    color: PosColors.textSecondary,
    fontSize: 16,
  },
  ticketLines: {
    gap: 12,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  lineTextGroup: {
    flex: 1,
    gap: 2,
  },
  lineText: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  lineTextServed: {
    color: PosColors.textMuted,
    textDecorationLine: 'line-through',
  },
  lineNotes: {
    color: PosColors.textSecondary,
    fontSize: 16,
  },
  statusChip: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusChipText: {
    fontSize: 15,
    fontWeight: '700',
  },
  serveAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 14,
    backgroundColor: PosColors.green,
  },
  serveAllButtonDisabled: {
    opacity: 0.35,
  },
  serveAllText: {
    color: PosColors.background,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
