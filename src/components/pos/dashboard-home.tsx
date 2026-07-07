import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Polygon, Polyline, Svg } from 'react-native-svg';

import { apiGet } from '@/api/client';
import {
  ChartIcon,
  CheckIcon,
  GridIcon,
  MusicNoteIcon,
  PeopleIcon,
  ReceiptIcon,
} from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import { BillSummary, listBills, listOrdersToday, OrderRow } from '@/data/order';
import { useMoney } from '@/data/settings';
import { listTables } from '@/data/tables';

// Same shape/endpoint as today-strip.tsx and reports.tsx's "Right Now" —
// intentionally not shared into a hook, each caller's refresh cadence differs.
type TodaySummary = { total_paid: number; open_bills: number };
type HourlyPoint = { hour: number; bill_count: number; baht: number };
type ChartsResponse = { date: string; hourly: HourlyPoint[]; top_items: { name: string; qty: number }[] };

type DashboardStats = {
  todayBaht: number;
  occupiedTables: number;
  pendingOrders: number;
  freeTables: number;
};

// Enriched pending order row for the Live Activity panel — OrderRow itself
// has no table_no or timestamp, so it's looked up against the bills list
// already fetched alongside it.
type ActivityItem = {
  id: string;
  itemName: string;
  quantity: number;
  status: string;
  tableNo: string;
};

type DashboardHomeProps = {
  onStartSelling: () => void;
  hasOpenShift: boolean;
  onOpenShift: () => void;
  onCloseShift: () => void;
};

export function DashboardHome({
  onStartSelling,
  hasOpenShift,
  onOpenShift,
  onCloseShift,
}: DashboardHomeProps) {
  const { t } = useTranslation();
  const money = useMoney();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [openBills, setOpenBills] = useState<BillSummary[]>([]);
  const [hourly, setHourly] = useState<HourlyPoint[] | null>(null);
  const [activity, setActivity] = useState<ActivityItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [summary, bills, orders, tables, charts] = await Promise.all([
        apiGet<TodaySummary>('/api/reports/summary').catch(() => null),
        listBills().catch(() => []),
        listOrdersToday().catch<OrderRow[]>(() => []),
        listTables().catch(() => []),
        apiGet<ChartsResponse>('/api/reports/charts').catch(() => null),
      ]);
      if (cancelled) return;
      const open = bills.filter((b) => b.status === 'open');
      const billsById = new Map(bills.map((b) => [b.id, b]));
      const pending = orders.filter((o) => o.status !== 'served' && o.status !== 'cancelled');
      setStats({
        todayBaht: summary?.total_paid ?? 0,
        occupiedTables: open.length,
        pendingOrders: pending.length,
        freeTables: Math.max(0, tables.length - open.length),
      });
      setOpenBills(open);
      setHourly(charts?.hourly ?? null);
      setActivity(
        pending.map((o) => ({
          id: o.id,
          itemName: o.item_name,
          quantity: o.quantity,
          status: o.status,
          tableNo: billsById.get(o.bill_id)?.table_no ?? '—',
        }))
      );
    }
    load();
    // Tighter than the 30s used elsewhere — this panel is explicitly framed
    // as "live", so it should feel closer to kitchen.tsx's 10s poll.
    const id = setInterval(load, 15_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  // Quick actions: shift-state-dependent color coding, per explicit request —
  // this is a deliberate exception to the app's usual single-purple-accent
  // rule, scoped to these 4 buttons only.
  const quickActions = [
    hasOpenShift
      ? { key: 'closeShift', label: t('dashboard.closeShift'), color: PosColors.red, onPress: onCloseShift }
      : { key: 'openShift', label: t('shift.openButton'), color: PosColors.green, onPress: onOpenShift },
    {
      key: 'cashDrawer',
      label: t('dashboard.cashDrawer'),
      color: PosColors.purple,
      onPress: () => Alert.alert(t('dashboard.cashDrawerTitle'), t('dashboard.cashDrawerMessage')),
    },
    { key: 'reports', label: t('dashboard.reports'), color: PosColors.blue, onPress: () => router.push('/reports') },
  ] as const;

  const tiles = [
    { key: 'sell', label: t('dashboard.startSelling'), Icon: GridIcon, onPress: onStartSelling },
    { key: 'tables', label: t('dashboard.manageTables'), Icon: GridIcon, onPress: () => router.push('/table-manage') },
    { key: 'music', label: t('dashboard.aiMusic'), Icon: MusicNoteIcon, onPress: () => router.push('/music') },
  ] as const;

  const maxHourlyBaht = hourly ? Math.max(1, ...hourly.map((h) => h.baht)) : 1;
  const linePoints = hourly
    ? hourly
        .map((h, i) => {
          const x = (i / Math.max(1, hourly.length - 1)) * 480;
          const y = 118 - Math.max(0, (h.baht / maxHourlyBaht) * 108);
          return `${x},${y}`;
        })
        .join(' ')
    : '';
  const areaPoints = hourly ? `0,120 ${linePoints} 480,120` : '';

  return (
    <View style={styles.screen}>
      <ScrollView style={styles.mainColumn} contentContainerStyle={styles.mainColumnContent}>
        <Text style={styles.title}>{t('dashboard.title')}</Text>

        <View style={styles.statsRow}>
          {(
            [
              { label: t('dashboard.todaySales'), value: stats ? money(stats.todayBaht) : '—', Icon: ChartIcon },
              { label: t('dashboard.occupiedTables'), value: stats ? String(stats.occupiedTables) : '—', Icon: PeopleIcon },
              { label: t('dashboard.pendingOrders'), value: stats ? String(stats.pendingOrders) : '—', Icon: ReceiptIcon },
              { label: t('dashboard.freeTables'), value: stats ? String(stats.freeTables) : '—', Icon: GridIcon },
            ] as const
          ).map(({ label, value, Icon }) => (
            <View key={label} style={styles.statCard}>
              <View style={styles.statBadge}>
                <Icon size={16} color={PosColors.textSecondary} />
              </View>
              <Text style={styles.statLabel}>{label}</Text>
              <Text style={styles.statValue}>{value}</Text>
            </View>
          ))}
        </View>

        <View style={styles.quickActionRow}>
          {quickActions.map(({ key, label, color, onPress }) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              onPress={onPress}
              style={[styles.quickActionButton, { backgroundColor: color }]}>
              <Text style={styles.quickActionLabel}>{label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.tileGrid}>
          {tiles.map(({ key, label, Icon, onPress }) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              onPress={onPress}
              style={[styles.tile, key === 'sell' && styles.tilePrimary]}>
              <Icon size={24} color={key === 'sell' ? PosColors.text : PosColors.textSecondary} />
              <Text style={[styles.tileLabel, key === 'sell' && styles.tileLabelPrimary]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sectionTitle}>{t('reports.hourlySales')}</Text>
        <View style={styles.chartCard}>
          {hourly ? (
            <Svg width="100%" height={120} viewBox="0 0 480 120">
              <Polygon points={areaPoints} fill={PosColors.teal} fillOpacity={0.12} />
              <Polyline
                points={linePoints}
                fill="none"
                stroke={PosColors.teal}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </Svg>
          ) : (
            <Text style={styles.emptyText}>—</Text>
          )}
        </View>

        <Text style={styles.sectionTitle}>{t('tables.title')}</Text>
        <View style={styles.listCard}>
          {openBills.length === 0 ? (
            <Text style={styles.emptyText}>{t('tables.empty')}</Text>
          ) : (
            openBills.map((b) => (
              <View key={b.id} style={styles.listRow}>
                <Text style={styles.listRowLabel}>{b.table_no}</Text>
                <Text style={styles.listRowValue}>{money(b.total / 100)}</Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <View style={styles.activityPanel}>
        <View style={styles.activityHeader}>
          <View style={styles.liveDot} />
          <Text style={styles.activityTitle}>{t('dashboard.liveActivity')}</Text>
        </View>
        <ScrollView contentContainerStyle={styles.activityListContent}>
          {activity.length === 0 ? (
            <Text style={styles.emptyText}>{t('dashboard.noActivity')}</Text>
          ) : (
            activity.map((item) => (
              <View key={item.id} style={styles.activityRow}>
                <View style={styles.activityRowTop}>
                  <Text style={styles.activityTable}>{item.tableNo}</Text>
                  <Text style={styles.activityStatus}>
                    {t(`kitchen.status.${item.status}`, { defaultValue: item.status })}
                  </Text>
                </View>
                <Text style={styles.activityItemName} numberOfLines={1}>
                  {item.quantity}× {item.itemName}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: 'row',
  },
  mainColumn: {
    flex: 1,
  },
  mainColumnContent: {
    padding: 28,
  },
  title: {
    color: PosColors.text,
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 20,
  },
  sectionTitle: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 24,
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 14,
  },
  statCard: {
    flex: 1,
    borderRadius: 18,
    padding: 18,
    gap: 8,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  statBadge: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PosColors.surfaceElevated,
  },
  statLabel: {
    color: PosColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  statValue: {
    color: PosColors.text,
    fontSize: 30,
    fontWeight: '800',
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  quickActionButton: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  tileGrid: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 20,
  },
  tile: {
    flex: 1,
    height: 96,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  tilePrimary: {
    backgroundColor: PosColors.purple,
    borderColor: PosColors.purple,
  },
  tileLabel: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '800',
  },
  tileLabelPrimary: {
    color: PosColors.text,
  },
  chartCard: {
    borderRadius: 18,
    padding: 18,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  listCard: {
    borderRadius: 18,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: PosColors.border,
  },
  listRowLabel: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  listRowValue: {
    color: PosColors.green,
    fontSize: 15,
    fontWeight: '700',
  },
  emptyText: {
    color: PosColors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 12,
  },
  activityPanel: {
    width: 260,
    borderLeftWidth: 1,
    borderLeftColor: PosColors.border,
    backgroundColor: PosColors.rail,
    paddingTop: 28,
  },
  activityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: PosColors.teal,
  },
  activityTitle: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  activityListContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    gap: 10,
  },
  activityRow: {
    borderRadius: 12,
    padding: 12,
    gap: 4,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  activityRowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activityTable: {
    color: PosColors.text,
    fontSize: 13,
    fontWeight: '800',
  },
  activityStatus: {
    color: PosColors.teal,
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  activityItemName: {
    color: PosColors.textSecondary,
    fontSize: 13,
  },
});
