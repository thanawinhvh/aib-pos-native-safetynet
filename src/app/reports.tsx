import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Path, Svg } from 'react-native-svg';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { apiGet } from '@/api/client';
import { ChartIcon } from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import { useMoney } from '@/data/settings';

// ── Inline icons (matching icons.tsx style: 24x24 viewBox, strokeWidth 1.8) ──

function BackIcon({ size = 20, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M15 5L8 12L15 19"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function RefreshIcon({ size = 20, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M4 4v4h4M20 20v-4h-4"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// ── Types (response shapes copied from aib_v2 routes; not exported by data/*) ──

type ReportSummary = {
  date: string;
  bill_count: number;
  open_bills: number;
  total_paid: number; // already baht
};

type HourlySales = { hour: number; bill_count: number; baht: number };
type TopItem = { name: string; qty: number };
type ReportCharts = { date: string; hourly: HourlySales[]; top_items: TopItem[] };

type Shift = {
  id: string;
  opened_at: string;
  opened_by: string;
  opening_cash: number;
  closed_at: string | null;
  closed_by: string | null;
  cash_sales: number;
  other_sales: number;
  total_sales: number;
  expected_cash: number;
  counted_cash: number | null;
  variance: number | null;
  notes: string;
  status: string;
};

const BAR_MAX_HEIGHT = 100;

function formatShiftTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function ReportsScreen() {
  const { t } = useTranslation();
  const money = useMoney();
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [charts, setCharts] = useState<ReportCharts | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(false);
      try {
        const [summaryData, chartsData, shiftsData] = await Promise.all([
          apiGet<ReportSummary>('/api/reports/summary'),
          apiGet<ReportCharts>('/api/reports/charts'),
          apiGet<Shift[]>('/api/shifts'),
        ]);
        if (cancelled) return;
        setSummary(summaryData);
        setCharts(chartsData);
        setShifts(shiftsData);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refresh = useCallback(() => setReloadToken((n) => n + 1), []);

  const maxHourlyBaht = Math.max(1, ...(charts?.hourly.map((h) => h.baht) ?? [0]));

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('reports.back')}
          onPress={() => router.back()}
          style={styles.iconButton}>
          <BackIcon />
        </Pressable>
        <View style={styles.headerTitleGroup}>
          <ChartIcon size={22} color={PosColors.textSecondary} />
          <Text style={styles.title}>{t('reports.title')}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('reports.refresh')}
          onPress={refresh}
          style={styles.iconButton}>
          <RefreshIcon />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('reports.loading')}</Text>
        </View>
      ) : error ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('reports.loadError')}</Text>
          <Pressable accessibilityRole="button" onPress={refresh} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>{t('reports.retry')}</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{t('reports.totalPaidToday')}</Text>
              <Text style={styles.summaryValue}>{money(summary?.total_paid ?? 0)}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{t('reports.billCount')}</Text>
              <Text style={styles.summaryValue}>{summary?.bill_count ?? 0}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{t('reports.openBills')}</Text>
              <Text style={styles.summaryValue}>{summary?.open_bills ?? 0}</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('reports.hourlySales')}</Text>
            <View style={styles.barChart}>
              {(charts?.hourly ?? []).map((h) => (
                <View key={h.hour} style={styles.barColumn}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: h.baht > 0 ? Math.max(4, (h.baht / maxHourlyBaht) * BAR_MAX_HEIGHT) : 2,
                      },
                    ]}
                  />
                  <Text style={styles.barLabel}>{h.hour}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('reports.topItems')}</Text>
            {(charts?.top_items.length ?? 0) === 0 ? (
              <Text style={styles.messageText}>{t('reports.noData')}</Text>
            ) : (
              <View style={styles.topItemsList}>
                {charts?.top_items.map((item, index) => (
                  <View key={item.name} style={styles.topItemRow}>
                    <Text style={styles.topItemRank}>{index + 1}</Text>
                    <Text style={styles.topItemName}>{item.name}</Text>
                    <Text style={styles.topItemQty}>
                      {t('reports.qty', { count: item.qty })}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('reports.shiftHistory')}</Text>
            {shifts.length === 0 ? (
              <Text style={styles.messageText}>{t('reports.noData')}</Text>
            ) : (
              <View style={styles.shiftList}>
                {shifts.map((shift) => {
                  const isOpen = shift.status === 'open';
                  const variance = shift.variance ?? 0;
                  return (
                    <View key={shift.id} style={styles.shiftCard}>
                      <View style={styles.shiftCardHeader}>
                        <Text style={styles.shiftStaff}>
                          {shift.opened_by} → {shift.closed_by ?? t('reports.stillOpen')}
                        </Text>
                        {isOpen ? (
                          <View style={styles.openPill}>
                            <Text style={styles.openPillText}>{t('reports.openPill')}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.shiftTime}>
                        {formatShiftTime(shift.opened_at)} — {formatShiftTime(shift.closed_at)}
                      </Text>
                      <View style={styles.shiftStatsRow}>
                        <View style={styles.shiftStat}>
                          <Text style={styles.shiftStatLabel}>{t('reports.totalSales')}</Text>
                          <Text style={styles.shiftStatValue}>{money(shift.total_sales / 100)}</Text>
                        </View>
                        <View style={styles.shiftStat}>
                          <Text style={styles.shiftStatLabel}>{t('reports.expectedCash')}</Text>
                          <Text style={styles.shiftStatValue}>{money(shift.expected_cash / 100)}</Text>
                        </View>
                        <View style={styles.shiftStat}>
                          <Text style={styles.shiftStatLabel}>{t('reports.countedCash')}</Text>
                          <Text style={styles.shiftStatValue}>
                            {shift.counted_cash != null ? money(shift.counted_cash / 100) : '—'}
                          </Text>
                        </View>
                        <View style={styles.shiftStat}>
                          <Text style={styles.shiftStatLabel}>{t('reports.variance')}</Text>
                          <Text
                            style={[
                              styles.shiftStatValue,
                              variance >= 0 ? styles.variancePositive : styles.varianceNegative,
                            ]}>
                            {money(variance / 100)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PosColors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: PosColors.border,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    color: PosColors.text,
    fontSize: 24,
    fontWeight: '800',
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerMessage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  messageText: {
    color: PosColors.textSecondary,
    fontSize: 16,
  },
  retryButton: {
    backgroundColor: PosColors.purple,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryButtonText: {
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  content: {
    padding: 24,
    gap: 24,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 16,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 16,
    padding: 20,
    gap: 8,
  },
  summaryLabel: {
    color: PosColors.textSecondary,
    fontSize: 16,
  },
  summaryValue: {
    color: PosColors.text,
    fontSize: 30,
    fontWeight: '800',
  },
  section: {
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 16,
    padding: 20,
    gap: 16,
  },
  sectionTitle: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  barChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: BAR_MAX_HEIGHT + 24,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  bar: {
    width: '60%',
    backgroundColor: PosColors.purple,
    borderRadius: 3,
  },
  barLabel: {
    color: PosColors.textMuted,
    fontSize: 11,
  },
  topItemsList: {
    gap: 12,
  },
  topItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  topItemRank: {
    color: PosColors.textMuted,
    fontSize: 18,
    fontWeight: '700',
    width: 24,
  },
  topItemName: {
    flex: 1,
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '600',
  },
  topItemQty: {
    color: PosColors.textSecondary,
    fontSize: 16,
  },
  shiftList: {
    gap: 16,
  },
  shiftCard: {
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 14,
    padding: 16,
    gap: 10,
  },
  shiftCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shiftStaff: {
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  openPill: {
    backgroundColor: PosColors.chefPickBg,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  openPillText: {
    color: PosColors.chefPickText,
    fontSize: 13,
    fontWeight: '700',
  },
  shiftTime: {
    color: PosColors.textSecondary,
    fontSize: 15,
  },
  shiftStatsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  shiftStat: {
    gap: 2,
    minWidth: 120,
  },
  shiftStatLabel: {
    color: PosColors.textMuted,
    fontSize: 13,
  },
  shiftStatValue: {
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  variancePositive: {
    color: PosColors.green,
  },
  varianceNegative: {
    color: '#F87171',
  },
});
