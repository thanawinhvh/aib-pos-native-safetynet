import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Path, Svg } from 'react-native-svg';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { apiGet, apiPost } from '@/api/client';
import { ChartIcon } from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import { listBills, listOrdersToday } from '@/data/order';
import { useMoney } from '@/data/settings';
import { listTables } from '@/data/tables';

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
  const [yesterdayTotal, setYesterdayTotal] = useState<number | null>(null);
  const [liveNow, setLiveNow] = useState<{
    pendingOrders: number;
    occupiedTables: number;
    freeTables: number;
  } | null>(null);
  const [morningReport, setMorningReport] = useState<{
    loading: boolean;
    text: string | null;
    error: boolean;
  }>({ loading: false, text: null, error: false });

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

      // "vs yesterday" is a nice-to-have comparison, not core data — fetch
      // it separately so a failure here never blocks the main report.
      try {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = yesterday.toISOString().slice(0, 10);
        const yesterdayCharts = await apiGet<ReportCharts>(
          `/api/reports/charts?date=${yesterdayStr}`
        );
        if (!cancelled) {
          setYesterdayTotal(yesterdayCharts.hourly.reduce((sum, h) => sum + h.baht, 0));
        }
      } catch {
        if (!cancelled) setYesterdayTotal(null);
      }

      // "Right now" operational counts — separate fetch, same reasoning as
      // the yesterday comparison: nice-to-have, must never block the main
      // (historical) report if any of these three calls fails.
      try {
        const [orders, bills, tables] = await Promise.all([listOrdersToday(), listBills(), listTables()]);
        if (cancelled) return;
        const pendingOrders = orders.filter((o) => o.status !== 'served' && o.status !== 'cancelled').length;
        const occupiedTableNos = new Set(
          bills.filter((b) => b.status === 'open').map((b) => b.table_no)
        );
        setLiveNow({
          pendingOrders,
          occupiedTables: occupiedTableNos.size,
          freeTables: Math.max(0, tables.length - occupiedTableNos.size),
        });
      } catch {
        if (!cancelled) setLiveNow(null);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const refresh = useCallback(() => setReloadToken((n) => n + 1), []);

  const triggerMorningReport = async () => {
    setMorningReport({ loading: true, text: null, error: false });
    try {
      const result = await apiPost<{ summary: { report_text: string } }>('/api/reports/daily_close', {});
      setMorningReport({ loading: false, text: result.summary.report_text, error: false });
    } catch {
      setMorningReport({ loading: false, text: null, error: true });
    }
  };

  const exportCsv = () => {
    if (!summary || !charts) return;
    const rows = [
      ['Section', 'Key', 'Value'],
      ['Summary', 'Date', summary.date],
      ['Summary', 'Bills', String(summary.bill_count)],
      ['Summary', 'Open Bills', String(summary.open_bills)],
      ['Summary', 'Total Paid', String(summary.total_paid)],
      ...charts.hourly.map((h) => ['Hourly', String(h.hour) + ':00', String(h.baht)]),
      ...charts.top_items.map((item, i) => ['Top Items', String(i + 1), `${item.name} x${item.qty}`]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    Share.share({ message: csv, title: `sales-${summary.date}.csv` });
  };

  // PDF export is web-only: React Native has no built-in print/PDF capability
  // and no PDF-capable package is installed (or installable — no network
  // access to add expo-print here). On web this is a real PDF via the
  // browser's own "Save as PDF" print dialog, same technique already used
  // in aib_v2's own frontend (Tables.tsx's QR-card print). Native platforms
  // keep using the CSV export above instead of a fake/broken PDF button.
  const canExportPdf = Platform.OS === 'web';

  const exportPdf = () => {
    if (!summary || !charts || Platform.OS !== 'web') return;
    const rows = (arr: string[][]) =>
      arr.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('');
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>sales-${summary.date}</title>
      <style>
        body { font-family: -apple-system, sans-serif; padding: 24px; color: #111; }
        h1 { font-size: 20px; margin-bottom: 4px; }
        h2 { font-size: 15px; margin: 20px 0 8px; }
        table { width: 100%; border-collapse: collapse; font-size: 13px; }
        td { padding: 4px 8px; border-bottom: 1px solid #ddd; }
        .muted { color: #666; font-size: 13px; }
      </style></head>
      <body onload="window.print();window.close()">
        <h1>${t('reports.title')} — ${summary.date}</h1>
        <p class="muted">${t('reports.billCount')}: ${summary.bill_count} · ${t('reports.totalPaidToday')}: ${money(summary.total_paid)} · ${t('reports.openBills')}: ${summary.open_bills}</p>
        ${liveNow ? `<p class="muted">${t('reports.rightNow')} — ${t('reports.pendingOrders')}: ${liveNow.pendingOrders} · ${t('reports.occupiedTables')}: ${liveNow.occupiedTables} · ${t('reports.freeTables')}: ${liveNow.freeTables}</p>` : ''}
        <h2>${t('reports.hourlySales')}</h2>
        <table>${rows(charts.hourly.map((h) => [`${h.hour}:00`, money(h.baht)]))}</table>
        <h2>${t('reports.topItems')}</h2>
        <table>${rows(charts.top_items.map((item, i) => [String(i + 1), item.name, String(item.qty)]))}</table>
      </body></html>`;
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(html);
    win.document.close();
  };

  const maxHourlyBaht = Math.max(1, ...(charts?.hourly.map((h) => h.baht) ?? [0]));
  const avgBillValue =
    summary && summary.bill_count > 0 ? summary.total_paid / summary.bill_count : 0;
  const vsYesterdayPercent =
    yesterdayTotal != null && yesterdayTotal > 0 && summary
      ? Math.round(((summary.total_paid - yesterdayTotal) / yesterdayTotal) * 100)
      : null;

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
          disabled={!summary || !charts}
          onPress={exportCsv}
          style={[styles.iconButton, (!summary || !charts) && { opacity: 0.4 }]}>
          <Text style={styles.csvButtonText}>{t('reports.exportCsv')}</Text>
        </Pressable>
        {canExportPdf && (
          <Pressable
            accessibilityRole="button"
            disabled={!summary || !charts}
            onPress={exportPdf}
            style={[styles.iconButton, (!summary || !charts) && { opacity: 0.4 }]}>
            <Text style={styles.csvButtonText}>{t('reports.exportPdf')}</Text>
          </Pressable>
        )}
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
          {liveNow && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>{t('reports.rightNow')}</Text>
              <View style={styles.summaryRow}>
                <View style={styles.summaryCard}>
                  <Text style={styles.summaryLabel}>{t('reports.pendingOrders')}</Text>
                  <Text style={styles.summaryValue}>{liveNow.pendingOrders}</Text>
                </View>
                <View style={styles.summaryCard}>
                  <Text style={styles.summaryLabel}>{t('reports.occupiedTables')}</Text>
                  <Text style={styles.summaryValue}>{liveNow.occupiedTables}</Text>
                </View>
                <View style={styles.summaryCard}>
                  <Text style={styles.summaryLabel}>{t('reports.freeTables')}</Text>
                  <Text style={styles.summaryValue}>{liveNow.freeTables}</Text>
                </View>
              </View>
            </View>
          )}

          <View style={styles.summaryRow}>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{t('reports.totalPaidToday')}</Text>
              <Text style={styles.summaryValue}>{money(summary?.total_paid ?? 0)}</Text>
              {vsYesterdayPercent != null && (
                <Text
                  style={[
                    styles.summaryDelta,
                    vsYesterdayPercent >= 0 ? styles.summaryDeltaUp : styles.summaryDeltaDown,
                  ]}>
                  {t('reports.vsYesterday', {
                    percent: vsYesterdayPercent > 0 ? `+${vsYesterdayPercent}` : vsYesterdayPercent,
                  })}
                </Text>
              )}
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{t('reports.billCount')}</Text>
              <Text style={styles.summaryValue}>{summary?.bill_count ?? 0}</Text>
            </View>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>{t('reports.avgBill')}</Text>
              <Text style={styles.summaryValue}>{money(avgBillValue)}</Text>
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
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('reports.morningTitle')}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={triggerMorningReport}
              disabled={morningReport.loading}
              style={[styles.morningButton, morningReport.loading && { opacity: 0.5 }]}>
              <Text style={styles.morningButtonText}>
                {morningReport.loading ? t('reports.morningGenerating') : t('reports.morningGenerate')}
              </Text>
            </Pressable>
            {morningReport.error && (
              <Text style={styles.messageText}>{t('reports.morningError')}</Text>
            )}
            {morningReport.text && (
              <>
                <View style={styles.morningTextBox}>
                  <Text style={styles.morningText}>{morningReport.text}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => Share.share({ message: morningReport.text! })}
                  style={styles.shareButton}>
                  <Text style={styles.shareButtonText}>{t('reports.morningShare')}</Text>
                </Pressable>
              </>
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
  summaryDelta: {
    fontSize: 13,
    fontWeight: '700',
  },
  summaryDeltaUp: {
    color: PosColors.green,
  },
  summaryDeltaDown: {
    color: '#F87171',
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
  csvButtonText: {
    color: PosColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  morningButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: PosColors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  morningButtonText: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  morningTextBox: {
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 12,
    padding: 14,
  },
  morningText: {
    color: PosColors.text,
    fontSize: 14,
    fontFamily: 'monospace',
    lineHeight: 22,
  },
  shareButton: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareButtonText: {
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '700',
  },
});
