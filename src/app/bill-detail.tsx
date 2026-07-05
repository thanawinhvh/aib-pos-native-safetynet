import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { apiGet, apiPatch, apiPost } from '@/api/client';
import { FlameIcon } from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import {
  BuffetPackage,
  BuffetSession,
  getBuffetSessionByBill,
  listBuffetPackages,
  startBuffetSession,
  submitBuffetRound,
} from '@/data/buffet';
import { OrderRow, voidOrder } from '@/data/order';
import { useMoney } from '@/data/settings';

// ── Inline icons (matching icons.tsx style: 24x24 viewBox, strokeWidth 1.8) ──

function BackIcon({ size = 20, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 5L8 12L15 19" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function PrinterIcon({ size = 18, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 8V4H17V8"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M5 18H4C3.4 18 3 17.6 3 17V10C3 9.4 3.4 9 4 9H20C20.6 9 21 9.4 21 10V17C21 17.6 20.6 18 20 18H19"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M7 14H17V20H7V14Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
  );
}

function TagIcon({ size = 16, color = PosColors.textSecondary }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M11.5 3H5C3.9 3 3 3.9 3 5V11.5C3 12 3.2 12.5 3.6 12.9L11.4 20.7C12.2 21.5 13.4 21.5 14.2 20.7L20.7 14.2C21.5 13.4 21.5 12.2 20.7 11.4L12.9 3.6C12.5 3.2 12 3 11.5 3Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Path d="M7.5 8C8.3 8 9 7.3 9 6.5C9 5.7 8.3 5 7.5 5C6.7 5 6 5.7 6 6.5C6 7.3 6.7 8 7.5 8Z" fill={color} />
    </Svg>
  );
}

function MergeIcon({ size = 16, color = PosColors.textSecondary }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M6 4V12C6 15 8 17 11 17H18" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M14 13L18 17L14 21" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M18 4L12 10" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

// ── Local API shapes (same documented shape as bills.tsx / order.ts) ────────

// GET /api/bills is constrained server-side to schemas.BillSummary — it only
// ever returns these 5 fields, even though the backend's SQL selects more
// (subtotal/discount/payment_method get silently dropped by FastAPI's
// response_model). Subtotal/discount are derived below from order lines
// instead of trusted from the bill object.
type Bill = {
  id: string;
  table_no: string;
  status: 'open' | 'paid' | 'cancelled' | 'pending_confirm' | 'voided';
  total: number;
  created_at: string;
};

function formatMmSs(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function statusPillStyle(status: Bill['status']) {
  if (status === 'paid') return { backgroundColor: PosColors.chefPickBg, color: PosColors.green };
  if (status === 'cancelled' || status === 'voided') return { backgroundColor: '#3A1B1E', color: '#F87171' };
  return { backgroundColor: '#241F3D', color: PosColors.purple };
}

export default function BillDetailScreen() {
  const { billId } = useLocalSearchParams<{ billId: string }>();
  const { t } = useTranslation();
  const money = useMoney();

  const [bill, setBill] = useState<Bill | null>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [openBills, setOpenBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  const [editingTable, setEditingTable] = useState(false);
  const [tableDraft, setTableDraft] = useState('');
  const [showDiscount, setShowDiscount] = useState(false);
  const [discountValue, setDiscountValue] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'flat'>('percent');
  const [showMerge, setShowMerge] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const [bills, rows] = await Promise.all([
        apiGet<Bill[]>('/api/bills'),
        apiGet<OrderRow[]>(`/api/orders?bill_id=${billId}`),
      ]);
      const found = bills.find((b) => b.id === billId) ?? null;
      setBill(found);
      setOrders(rows);
      setOpenBills(bills.filter((b) => b.status === 'open' && b.id !== billId));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [billId]);

  useEffect(() => {
    load();
  }, [load]);

  const isOpen = bill?.status === 'open';

  const handleVoidLine = (order: OrderRow) => {
    Alert.alert(t('billDetail.voidConfirmTitle'), t('billDetail.voidConfirmMessage', { name: order.item_name }), [
      { text: t('shift.cancel'), style: 'cancel' },
      {
        text: t('billDetail.voidConfirmButton'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await voidOrder(order.id);
            await load();
          } catch (e) {
            Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const handleMoveTable = async () => {
    const next = tableDraft.trim();
    if (!next || !bill) {
      setEditingTable(false);
      return;
    }
    setBusy(true);
    try {
      await apiPost(`/api/bills/${bill.id}/move-table`, { table_no: next });
      setEditingTable(false);
      await load();
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleApplyDiscount = async () => {
    const value = parseFloat(discountValue);
    if (!bill || Number.isNaN(value) || value < 0) return;
    setBusy(true);
    try {
      await apiPatch(`/api/bills/${bill.id}/discount`, {
        discount_type: discountType,
        discount_value: discountType === 'flat' ? Math.round(value * 100) : value,
      });
      setShowDiscount(false);
      setDiscountValue('');
      await load();
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleMergeInto = async (targetBillId: string) => {
    if (!bill) return;
    setBusy(true);
    try {
      await apiPost(`/api/bills/${bill.id}/merge`, { target_bill_id: targetBillId });
      setShowMerge(false);
      router.back();
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleReprint = async () => {
    if (!bill) return;
    setBusy(true);
    try {
      await apiPost(`/api/orders/bill/${bill.id}/reprint`, {});
      Alert.alert(t('billDetail.reprintSentTitle'), t('billDetail.reprintSentMessage'));
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const activeOrders = useMemo(() => orders.filter((o) => o.status !== 'voided'), [orders]);
  const computedSubtotal = useMemo(
    () => activeOrders.reduce((sum, o) => sum + o.unit_price * o.quantity, 0),
    [activeOrders]
  );
  // The API never returns a discount field — the backend applies it directly
  // to `total`, so back it out by comparing against the line-item subtotal.
  const computedDiscount = bill ? Math.max(0, computedSubtotal - bill.total) : 0;

  if (loading) {
    return (
      <View style={styles.centerScreen}>
        <ActivityIndicator color={PosColors.purple} />
      </View>
    );
  }

  if (error || !bill) {
    return (
      <View style={styles.centerScreen}>
        <Text style={styles.messageText}>{t('billDetail.loadError')}</Text>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.retryButton}>
          <Text style={styles.retryButtonText}>{t('kitchen.back')}</Text>
        </Pressable>
      </View>
    );
  }

  const pill = statusPillStyle(bill.status);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.iconButton}>
          <BackIcon />
        </Pressable>

        {editingTable ? (
          <TextInput
            value={tableDraft}
            onChangeText={setTableDraft}
            onSubmitEditing={handleMoveTable}
            onBlur={handleMoveTable}
            autoFocus
            style={styles.tableInput}
          />
        ) : (
          <Pressable
            accessibilityRole="button"
            disabled={!isOpen}
            onPress={() => {
              setTableDraft(bill.table_no);
              setEditingTable(true);
            }}
            style={styles.titleGroup}>
            <Text style={styles.title}>{t('order.table', { n: bill.table_no })}</Text>
          </Pressable>
        )}

        <View style={[styles.statusPill, { backgroundColor: pill.backgroundColor }]}>
          <Text style={[styles.statusPillText, { color: pill.color }]}>
            {t(`bills.filter.${bill.status === 'voided' ? 'cancelled' : bill.status === 'pending_confirm' ? 'open' : bill.status}`)}
          </Text>
        </View>
      </View>

      {isOpen && (
        <View style={styles.actionsRow}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => setShowDiscount(true)} style={styles.actionChip}>
            <TagIcon />
            <Text style={styles.actionChipText}>{t('billDetail.discount')}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={busy || openBills.length === 0}
            onPress={() => setShowMerge(true)}
            style={[styles.actionChip, openBills.length === 0 && styles.actionChipDisabled]}>
            <MergeIcon />
            <Text style={styles.actionChipText}>{t('billDetail.merge')}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={handleReprint} style={styles.actionChip}>
            <PrinterIcon size={16} color={PosColors.textSecondary} />
            <Text style={styles.actionChipText}>{t('billDetail.reprint')}</Text>
          </Pressable>
        </View>
      )}

      <FlatList
        data={activeOrders}
        keyExtractor={(o) => o.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.messageText}>{t('billDetail.noItems')}</Text>}
        renderItem={({ item }) => (
          <View style={styles.lineRow}>
            <View style={styles.lineInfo}>
              <Text style={styles.lineName}>
                {item.quantity}x {item.item_name}
              </Text>
              {!!item.notes && <Text style={styles.lineNotes}>{item.notes}</Text>}
              <Text style={styles.lineStatus}>{t(`kitchen.status.${item.status as 'pending' | 'cooking' | 'ready' | 'served'}`, { defaultValue: item.status })}</Text>
            </View>
            <Text style={styles.lineTotal}>{money((item.unit_price * item.quantity) / 100)}</Text>
            {isOpen && (
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => handleVoidLine(item)}
                style={styles.voidButton}>
                <Text style={styles.voidButtonText}>{t('billDetail.void')}</Text>
              </Pressable>
            )}
          </View>
        )}
      />

      <View style={styles.totals}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>{t('order.subtotal')}</Text>
          <Text style={styles.totalValue}>{money(computedSubtotal / 100)}</Text>
        </View>
        {computedDiscount > 0 && (
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{t('billDetail.discount')}</Text>
            <Text style={[styles.totalValue, styles.discountValue]}>-{money(computedDiscount / 100)}</Text>
          </View>
        )}
        <View style={styles.totalRow}>
          <Text style={styles.grandTotalLabel}>{t('order.total')}</Text>
          <Text style={styles.grandTotalValue}>{money(bill.total / 100)}</Text>
        </View>
      </View>

      <Modal visible={showDiscount} transparent animationType="fade" onRequestClose={() => setShowDiscount(false)}>
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('billDetail.discountTitle')}</Text>
            <View style={styles.typeRow}>
              {(['percent', 'flat'] as const).map((type) => {
                const active = type === discountType;
                return (
                  <Pressable
                    key={type}
                    accessibilityRole="button"
                    onPress={() => setDiscountType(type)}
                    style={[styles.typeButton, active && styles.typeButtonActive]}>
                    <Text style={[styles.typeButtonText, active && styles.typeButtonTextActive]}>
                      {t(`billDetail.discountType.${type}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={discountValue}
              onChangeText={setDiscountValue}
              keyboardType="decimal-pad"
              placeholder={discountType === 'percent' ? '10' : '50'}
              placeholderTextColor={PosColors.textSecondary}
              style={styles.input}
            />
            <View style={styles.cardButtonRow}>
              <Pressable accessibilityRole="button" onPress={() => setShowDiscount(false)} style={[styles.cardButton, styles.cancelButton]}>
                <Text style={styles.cancelButtonText}>{t('shift.cancel')}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={handleApplyDiscount} style={[styles.cardButton, styles.confirmButton]}>
                <Text style={styles.confirmButtonText}>{t('billDetail.apply')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showMerge} transparent animationType="fade" onRequestClose={() => setShowMerge(false)}>
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t('billDetail.mergeTitle')}</Text>
            <FlatList
              data={openBills}
              keyExtractor={(b) => b.id}
              style={styles.mergeList}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => handleMergeInto(item.id)}
                  style={styles.mergeRow}>
                  <Text style={styles.mergeRowTable}>{t('order.table', { n: item.table_no })}</Text>
                  <Text style={styles.mergeRowTotal}>{money(item.total / 100)}</Text>
                </Pressable>
              )}
            />
            <Pressable accessibilityRole="button" onPress={() => setShowMerge(false)} style={[styles.cardButton, styles.cancelButton]}>
              <Text style={styles.cancelButtonText}>{t('shift.cancel')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PosColors.background,
  },
  centerScreen: {
    flex: 1,
    backgroundColor: PosColors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: PosColors.border,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleGroup: {
    flex: 1,
  },
  title: {
    color: PosColors.text,
    fontSize: 28,
    fontWeight: '800',
  },
  tableInput: {
    flex: 1,
    color: PosColors.text,
    fontSize: 28,
    fontWeight: '800',
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  statusPill: {
    paddingHorizontal: 14,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPillText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 24,
    paddingTop: 16,
  },
  actionChip: {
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
  actionChipDisabled: {
    opacity: 0.4,
  },
  actionChipText: {
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  list: {
    padding: 24,
    gap: 10,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 14,
    padding: 16,
  },
  lineInfo: {
    flex: 1,
    gap: 2,
  },
  lineName: {
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  lineNotes: {
    color: PosColors.textSecondary,
    fontSize: 14,
  },
  lineStatus: {
    color: PosColors.textMuted,
    fontSize: 13,
  },
  lineTotal: {
    color: PosColors.green,
    fontSize: 18,
    fontWeight: '700',
  },
  voidButton: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voidButtonText: {
    color: '#F87171',
    fontSize: 14,
    fontWeight: '700',
  },
  messageText: {
    color: PosColors.textSecondary,
    fontSize: 16,
    textAlign: 'center',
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
  totals: {
    borderTopWidth: 1,
    borderTopColor: PosColors.border,
    paddingHorizontal: 24,
    paddingVertical: 16,
    gap: 8,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  totalLabel: {
    color: PosColors.textSecondary,
    fontSize: 16,
  },
  totalValue: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  discountValue: {
    color: '#F87171',
  },
  grandTotalLabel: {
    color: PosColors.textSecondary,
    fontSize: 18,
    fontWeight: '700',
  },
  grandTotalValue: {
    color: PosColors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(6,8,16,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: 380,
    maxHeight: 500,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 20,
    padding: 24,
    gap: 12,
  },
  cardTitle: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 4,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typeButton: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeButtonActive: {
    borderColor: PosColors.purple,
    backgroundColor: PosColors.surfaceElevated,
  },
  typeButtonText: {
    color: PosColors.textSecondary,
    fontSize: 15,
    fontWeight: '700',
  },
  typeButtonTextActive: {
    color: PosColors.text,
  },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    paddingHorizontal: 14,
    color: PosColors.text,
    fontSize: 17,
  },
  cardButtonRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  cardButton: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
  },
  cancelButtonText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  confirmButton: {
    backgroundColor: PosColors.purple,
  },
  confirmButtonText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  mergeList: {
    maxHeight: 280,
  },
  mergeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 52,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    marginBottom: 8,
  },
  mergeRowTable: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  mergeRowTotal: {
    color: PosColors.green,
    fontSize: 15,
    fontWeight: '700',
  },
});
