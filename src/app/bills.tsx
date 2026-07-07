import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Path as SvgPath, Svg as SvgRoot } from 'react-native-svg';

import { apiGet, apiPost } from '@/api/client';
import { SearchIcon } from '@/components/pos/icons';
import { PaymentModal } from '@/components/pos/payment-modal';
import { PosColors } from '@/constants/theme';
import { clearCustomerSessionNote } from '@/data/customer-session';
import { PaymentMethod } from '@/data/order';
import { useMoney } from '@/data/settings';

// ── inline icons (no icon library; matches src/components/pos/icons.tsx style) ──

function BackIcon({ size = 20, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <SvgRoot width={size} height={size} viewBox="0 0 24 24" fill="none">
      <SvgPath
        d="M15 5L8 12L15 19"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </SvgRoot>
  );
}

function RefreshIcon({ size = 18, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <SvgRoot width={size} height={size} viewBox="0 0 24 24" fill="none">
      <SvgPath
        d="M4 4V9H9"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <SvgPath
        d="M20 20V15H15"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <SvgPath
        d="M5.5 9C6.9 6 9.7 4 13 4C17.4 4 21 7.6 21 12M18.5 15C17.1 18 14.3 20 11 20C6.6 20 3 16.4 3 12"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </SvgRoot>
  );
}

// GET /api/bills is constrained server-side to schemas.BillSummary — only
// these 5 fields actually come through on the wire (subtotal/discount/
// customer_name/payment_method are selected in the backend's SQL but get
// silently dropped by FastAPI's response_model filtering).
type Bill = {
  id: string;
  table_no: string;
  status: 'open' | 'paid' | 'cancelled' | 'pending_confirm' | 'voided';
  total: number;
  created_at: string;
};

type StatusFilter = 'all' | 'open' | 'paid' | 'cancelled';
const FILTERS: StatusFilter[] = ['all', 'open', 'paid', 'cancelled'];

function statusPillStyle(status: Bill['status']) {
  if (status === 'paid') return { backgroundColor: PosColors.chefPickBg, color: PosColors.green };
  if (status === 'cancelled' || status === 'voided') return { backgroundColor: '#3A1B1E', color: '#F87171' };
  return { backgroundColor: '#241F3D', color: PosColors.purple }; // open / pending_confirm
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

export default function BillsScreen() {
  const { t } = useTranslation();
  const money = useMoney();

  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [payTarget, setPayTarget] = useState<Bill | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (opts: { silent?: boolean } = {}) => {
    if (opts.silent) setRefreshing(true);
    else setLoading(true);
    setError(false);
    try {
      const data = await apiGet<Bill[]>('/api/bills');
      setBills(data);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredBills = useMemo(() => {
    const query = search.trim().toLowerCase();
    return bills.filter((bill) => {
      if (filter !== 'all' && bill.status !== filter) return false;
      if (query.length === 0) return true;
      return bill.table_no?.toLowerCase().includes(query);
    });
  }, [bills, filter, search]);

  // Computed from the currently loaded list (last 50 bills), not a true
  // day-total query against the backend.
  const loadedPaidTotal = useMemo(
    () => bills.filter((b) => b.status === 'paid').reduce((sum, b) => sum + b.total, 0),
    [bills]
  );

  const handleConfirmPayment = async (method: PaymentMethod, amountSatang: number) => {
    if (!payTarget) return;
    setBusyId(payTarget.id);
    try {
      await apiPost(`/api/bills/${payTarget.id}/pay`, { method, amount: amountSatang });
      setPayTarget(null);
      clearCustomerSessionNote(payTarget.id); // walk-in session note is scoped to this visit only
      await load({ silent: true });
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = (bill: Bill) => {
    Alert.alert(t('bills.cancelConfirmTitle'), t('bills.cancelConfirmMessage', { table: bill.table_no }), [
      { text: t('shift.cancel'), style: 'cancel' },
      {
        text: t('bills.cancelConfirmButton'),
        style: 'destructive',
        onPress: async () => {
          setBusyId(bill.id);
          try {
            await apiPost(`/api/bills/${bill.id}/cancel`, {});
            clearCustomerSessionNote(bill.id); // walk-in session note is scoped to this visit only
            await load({ silent: true });
          } catch (e) {
            Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>{t('bills.title')}</Text>
          <Text style={styles.subtitle}>
            {t('bills.loadedPaidTotal', { amount: money(loadedPaidTotal / 100) })}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => load({ silent: true })}
          style={styles.refreshButton}>
          <RefreshIcon />
          <Text style={styles.refreshButtonText}>{t('bills.refresh')}</Text>
        </Pressable>
      </View>

      <View style={styles.toolbar}>
        <View style={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = f === filter;
            return (
              <Pressable
                key={f}
                accessibilityRole="button"
                onPress={() => setFilter(f)}
                style={[styles.filterChip, active && styles.filterChipActive]}>
                <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                  {t(`bills.filter.${f}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.searchBar}>
          <SearchIcon size={16} color={PosColors.textSecondary} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('bills.searchPlaceholder')}
            placeholderTextColor={PosColors.textSecondary}
            style={styles.searchInput}
          />
        </View>
      </View>

      {loading ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('bills.loading')}</Text>
        </View>
      ) : error ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('bills.loadError')}</Text>
          <Pressable accessibilityRole="button" onPress={() => load()} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>{t('bills.retry')}</Text>
          </Pressable>
        </View>
      ) : filteredBills.length === 0 ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('bills.empty')}</Text>
        </View>
      ) : (
        <FlatList
          data={filteredBills}
          keyExtractor={(bill) => bill.id}
          refreshing={refreshing}
          onRefresh={() => load({ silent: true })}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const pill = statusPillStyle(item.status);
            const isOpen = item.status === 'open';
            const rowBusy = busyId === item.id;
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/bill-detail', params: { billId: item.id } })}
                style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.rowTable}>
                    {item.table_no ? t('order.table', { n: item.table_no }) : `#${item.id.slice(0, 8)}`}
                  </Text>
                  <Text style={styles.rowTime}>{formatTime(item.created_at)}</Text>
                </View>

                <View style={[styles.statusPill, { backgroundColor: pill.backgroundColor }]}>
                  <Text style={[styles.statusPillText, { color: pill.color }]}>
                    {t(`bills.filter.${item.status === 'voided' ? 'cancelled' : (item.status as StatusFilter)}` )}
                  </Text>
                </View>

                <View style={styles.rowAmount}>
                  <Text style={styles.rowTotal}>{money(item.total / 100)}</Text>
                </View>

                {isOpen ? (
                  <View style={styles.rowActions}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={rowBusy}
                      onPress={() => setPayTarget(item)}
                      style={[styles.actionButton, styles.payButton, rowBusy && styles.actionButtonDisabled]}>
                      <Text style={styles.payButtonText}>{t('bills.pay')}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={rowBusy}
                      onPress={() => handleCancel(item)}
                      style={[styles.actionButton, styles.cancelActionButton, rowBusy && styles.actionButtonDisabled]}>
                      <Text style={styles.cancelActionButtonText}>{t('bills.cancel')}</Text>
                    </Pressable>
                  </View>
                ) : (
                  <View style={styles.rowActionsSpacer} />
                )}
              </Pressable>
            );
          }}
        />
      )}

      <PaymentModal
        visible={payTarget !== null}
        billId={payTarget?.id ?? null}
        totalBaht={(payTarget?.total ?? 0) / 100}
        // This list doesn't fetch which member (if any) is attached to a
        // bill — point redemption is only offered from the main order flow.
        attachedMember={null}
        onCancel={() => setPayTarget(null)}
        onConfirm={handleConfirmPayment}
        busy={busyId !== null}
      />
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
    gap: 16,
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 16,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: PosColors.text,
    fontSize: 32,
    fontWeight: '800',
  },
  subtitle: {
    color: PosColors.textSecondary,
    fontSize: 16,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  refreshButtonText: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 28,
    paddingBottom: 16,
    gap: 16,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 10,
  },
  filterChip: {
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    borderColor: PosColors.purple,
    backgroundColor: PosColors.surfaceElevated,
  },
  filterChipText: {
    color: PosColors.textSecondary,
    fontSize: 16,
    fontWeight: '700',
  },
  filterChipTextActive: {
    color: PosColors.text,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 44,
    minWidth: 280,
  },
  searchInput: {
    flex: 1,
    color: PosColors.text,
    fontSize: 16,
  },
  list: {
    paddingHorizontal: 28,
    paddingBottom: 24,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    minHeight: 76,
  },
  rowMain: {
    flex: 1.4,
    gap: 2,
  },
  rowTable: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  rowCustomer: {
    color: PosColors.textSecondary,
    fontSize: 15,
  },
  rowTime: {
    color: PosColors.textMuted,
    fontSize: 14,
  },
  statusPill: {
    paddingHorizontal: 14,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPillText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  rowAmount: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 2,
  },
  rowTotal: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  rowPaymentMethod: {
    color: PosColors.textSecondary,
    fontSize: 14,
  },
  rowActions: {
    flexDirection: 'row',
    gap: 8,
  },
  rowActionsSpacer: {
    width: 176,
  },
  actionButton: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonDisabled: {
    opacity: 0.4,
  },
  payButton: {
    backgroundColor: PosColors.green,
  },
  payButtonText: {
    color: PosColors.background,
    fontSize: 15,
    fontWeight: '800',
  },
  cancelActionButton: {
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  cancelActionButtonText: {
    color: '#F87171',
    fontSize: 15,
    fontWeight: '800',
  },
  centerMessage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  messageText: {
    color: PosColors.textSecondary,
    fontSize: 15,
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
});
