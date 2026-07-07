import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Rect, Svg } from 'react-native-svg';

import { apiGet } from '@/api/client';
import {
  CheckIcon,
  ChartIcon,
  GridIcon,
  MusicNoteIcon,
  PeopleIcon,
  ReceiptIcon,
} from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import { BillSummary, listBills, listOrdersToday } from '@/data/order';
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

type DashboardHomeProps = {
  onStartSelling: () => void;
  hasOpenShift: boolean;
  onCloseShift: () => void;
};

export function DashboardHome({ onStartSelling, hasOpenShift, onCloseShift }: DashboardHomeProps) {
  const { t } = useTranslation();
  const money = useMoney();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [openBills, setOpenBills] = useState<BillSummary[]>([]);
  const [hourly, setHourly] = useState<HourlyPoint[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [summary, bills, orders, tables, charts] = await Promise.all([
        apiGet<TodaySummary>('/api/reports/summary').catch(() => null),
        listBills().catch(() => []),
        listOrdersToday().catch(() => []),
        listTables().catch(() => []),
        apiGet<ChartsResponse>('/api/reports/charts').catch(() => null),
      ]);
      if (cancelled) return;
      const open = bills.filter((b) => b.status === 'open');
      const pendingOrders = orders.filter(
        (o) => o.status !== 'served' && o.status !== 'cancelled'
      ).length;
      setStats({
        todayBaht: summary?.total_paid ?? 0,
        occupiedTables: open.length,
        pendingOrders,
        freeTables: Math.max(0, tables.length - open.length),
      });
      setOpenBills(open);
      setHourly(charts?.hourly ?? null);
    }
    load();
    const id = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  // ponytail: only the primary action (New Sale) gets the purple accent —
  // same rule the rest of the app already uses (active category, CTA button).
  // Everything else stays on the app's existing neutral surface, not a new
  // rainbow of colors.
  const tiles = [
    { key: 'sell', label: t('dashboard.startSelling'), Icon: GridIcon, primary: true, onPress: onStartSelling },
    { key: 'tables', label: t('dashboard.manageTables'), Icon: GridIcon, primary: false, onPress: () => router.push('/table-manage') },
    { key: 'reports', label: t('dashboard.reports'), Icon: ChartIcon, primary: false, onPress: () => router.push('/reports') },
    { key: 'music', label: t('dashboard.aiMusic'), Icon: MusicNoteIcon, primary: false, onPress: () => router.push('/music') },
    // Only surfaced once a shift is actually open — closing a shift that was
    // never opened doesn't mean anything.
    ...(hasOpenShift
      ? [{ key: 'closeShift', label: t('dashboard.closeShift'), Icon: CheckIcon, primary: false, onPress: onCloseShift }]
      : []),
  ] as const;

  const maxHourlyBaht = hourly ? Math.max(1, ...hourly.map((h) => h.baht)) : 1;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.screenContent}>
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

      <View style={styles.tileGrid}>
        {tiles.map(({ key, label, Icon, primary, onPress }) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            onPress={onPress}
            style={[styles.tile, primary && styles.tilePrimary]}>
            <Icon size={28} color={primary ? PosColors.text : PosColors.textSecondary} />
            <Text style={[styles.tileLabel, primary && styles.tileLabelPrimary]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionTitle}>{t('reports.hourlySales')}</Text>
      <View style={styles.chartCard}>
        {hourly ? (
          <Svg width="100%" height={120} viewBox="0 0 480 120">
            {hourly.map((h, i) => {
              const barWidth = 480 / 24 - 2;
              const barHeight = Math.max(2, (h.baht / maxHourlyBaht) * 110);
              return (
                <Rect
                  key={h.hour}
                  x={i * (480 / 24) + 1}
                  y={120 - barHeight}
                  width={barWidth}
                  height={barHeight}
                  rx={2}
                  fill={h.baht > 0 ? PosColors.purple : PosColors.border}
                />
              );
            })}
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
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  screenContent: {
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
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 20,
  },
  tile: {
    width: '48.5%',
    height: 120,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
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
    fontSize: 16,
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
});
