import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { CategoryRail } from '@/components/pos/category-rail';
import { CloseShiftModal } from '@/components/pos/close-shift-modal';
import { DashboardHome } from '@/components/pos/dashboard-home';
import { TodayStrip } from '@/components/pos/today-strip';
import { SearchIcon } from '@/components/pos/icons';
import { ItemOptionsModal } from '@/components/pos/item-options-modal';
import { MenuCard } from '@/components/pos/menu-card';
import { OpenTablesModal } from '@/components/pos/open-tables-modal';
import { OrderPanel } from '@/components/pos/order-panel';
import { PaymentModal } from '@/components/pos/payment-modal';
import { SettingsModal } from '@/components/pos/settings-modal';
import { PosColors } from '@/constants/theme';
import { clearCustomerSessionNote } from '@/data/customer-session';
import { fetchCategories, fetchMenu, MenuCategory, MenuItem, useMenuOffline } from '@/data/menu';
import { Member } from '@/data/members';
import { normalizeMenuOptions } from '@/data/menu-options';
import {
  addOrderItem,
  BillSummary,
  computeTotals,
  listBills,
  listOrders,
  openBill,
  OrderLine,
  OrderRow,
  payBill,
  PaymentMethod,
  printReceipt,
  setOrderQuantity,
  voidOrder,
} from '@/data/order';
import { useTaxInclusive, useTaxRatePercent } from '@/data/settings';
import { closeShift, getCurrentShift, openShift, Shift } from '@/data/shift';
import { SupportedLanguage } from '@/i18n';

const DEFAULT_TABLE_NO = '12';
const ALL_CATEGORY_ID = 'all';

// Shared row → cart-line transform: used both to resume a table's cart on
// load/switch and to jump straight to another already-open table's cart.
function rowsToCart(rows: OrderRow[]): {
  lines: OrderLine[];
  sent: Record<string, { orderId: string; qty: number }>;
} {
  return {
    lines: rows.map((r) => ({
      id: r.id,
      name: r.item_name,
      unitPrice: r.unit_price / 100,
      qty: r.quantity,
      modifiers: r.notes ? r.notes.split(', ') : [],
    })),
    sent: Object.fromEntries(rows.map((r) => [r.id, { orderId: r.id, qty: r.quantity }])),
  };
}

// Two picks of the same dish with different modifiers (e.g. spice level) are
// separate cart lines, not one line with a mixed qty — key on both.
function cartLineId(itemId: string, modifierNames: string[]): string {
  return modifierNames.length === 0 ? itemId : `${itemId}::${[...modifierNames].sort().join('|')}`;
}

export default function PosScreen() {
  const { t, i18n } = useTranslation();
  const currentLanguage = i18n.language as SupportedLanguage;
  const taxRatePercent = useTaxRatePercent();
  const taxInclusive = useTaxInclusive();
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [activeCategory, setActiveCategory] = useState<string>(ALL_CATEGORY_ID);
  const [searchQuery, setSearchQuery] = useState('');
  const [orderLines, setOrderLines] = useState<OrderLine[]>([]);
  const [billId, setBillId] = useState<string | null>(null);
  const [tableNo, setTableNo] = useState(DEFAULT_TABLE_NO);
  // lineId → the backend order row it maps to, and the qty last synced there.
  const [sentLines, setSentLines] = useState<Record<string, { orderId: string; qty: number }>>({});
  const [busy, setBusy] = useState(false);
  const [shift, setShift] = useState<Shift | null>(null);
  const [staffName, setStaffName] = useState('');
  const [openingCash, setOpeningCash] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showCloseShift, setShowCloseShift] = useState(false);
  // Voluntary open-shift entry from the Dashboard's "Open Shift" quick action
  // — distinct from the forced gate below, which still blocks the sell
  // screen outright whenever no shift is open.
  const [showOpenShift, setShowOpenShift] = useState(false);
  // Bumped after payment / send-to-kitchen so the TodayStrip refetches immediately.
  const [statsVersion, setStatsVersion] = useState(0);
  // App opens on the Dashboard; "New Sale" (or the brand mark, to come back) toggles this.
  const [showDashboard, setShowDashboard] = useState(true);
  const [showPayment, setShowPayment] = useState(false);
  const [showTables, setShowTables] = useState(false);
  const [openBillsList, setOpenBillsList] = useState<BillSummary[]>([]);
  const [optionsItem, setOptionsItem] = useState<MenuItem | null>(null);
  const [attachedMember, setAttachedMember] = useState<Member | null>(null);
  const isMenuOffline = useMenuOffline();

  // Bookings screen passes presetTable when the user taps "Open table".
  // We dedupe on presetTick (unique per press), not presetTable's value —
  // re-opening the SAME table twice would otherwise never re-trigger this
  // effect, since identical params don't change the useEffect dependency.
  const { presetTable, presetTick } = useLocalSearchParams<{
    presetTable?: string;
    presetTick?: string;
  }>();
  const appliedPresetTickRef = useRef<string | null>(null);
  useEffect(() => {
    if (!presetTable || !presetTick || presetTick === appliedPresetTickRef.current) return;
    appliedPresetTickRef.current = presetTick;
    setTableNo(presetTable);
    setOrderLines([]);
    setBillId(null);
    setSentLines({});
    setAttachedMember(null);
  }, [presetTable, presetTick]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(false);
      // Split from the shift check: fetchMenu/fetchCategories fall back to a
      // cached copy when offline (see data/menu.ts), but a shift check truly
      // needs a live connection — bundling them in one Promise.all would let
      // a shift-check failure blow away a perfectly good cached menu.
      try {
        const [menuData, categoryData] = await Promise.all([fetchMenu(), fetchCategories()]);
        if (cancelled) return;
        setMenu(menuData);
        setCategories(categoryData);
      } catch {
        if (!cancelled) setError(true);
      }
      try {
        const currentShift = await getCurrentShift();
        if (!cancelled) setShift(currentShift);
      } catch {
        // offline or backend down — leave shift state as-is rather than
        // treating it as a menu-load failure
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  // Resume an open bill for the current table (e.g. after an app reload, or
  // when switching to a table that already ordered) so the cart matches what
  // the kitchen already has — otherwise Pay would close the real bill at a
  // higher total than the screen shows.
  useEffect(() => {
    if (billId || orderLines.length > 0) return;
    let cancelled = false;
    async function resume() {
      const bills = await listBills().catch(() => []);
      const open = bills.find((b) => b.table_no === tableNo && b.status === 'open');
      if (!open || cancelled) return;
      const rows = await listOrders(open.id).catch(() => []);
      if (cancelled || rows.length === 0) return;
      setBillId(open.id);
      const { lines, sent } = rowsToCart(rows);
      setOrderLines(lines);
      setSentLines(sent);
    }
    resume();
    return () => {
      cancelled = true;
    };
  }, [tableNo, billId, orderLines.length]);

  const railCategories = useMemo<MenuCategory[]>(
    () => [
      { id: ALL_CATEGORY_ID, name: t('menu.all'), route: '', display_order: -1, item_count: menu.length },
      ...categories,
    ],
    [categories, menu.length, t]
  );

  const itemName = useCallback(
    (item: MenuItem) => (currentLanguage === 'th' ? item.name_th || item.name : item.name),
    [currentLanguage]
  );

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (query.length > 0) {
      return menu.filter((item) => itemName(item).toLowerCase().includes(query));
    }
    if (activeCategory === ALL_CATEGORY_ID) return menu;
    // ponytail: /api/menu's item.category is the category *name*, not the
    // /api/menu/categories id — match by name via the selected category.
    const activeCategoryName = categories.find((category) => category.id === activeCategory)?.name;
    return menu.filter((item) => item.category === activeCategoryName);
  }, [menu, categories, activeCategory, searchQuery, itemName]);

  const headerTitle =
    activeCategory === ALL_CATEGORY_ID
      ? t('menu.headerTitleAll')
      : categories.find((category) => category.id === activeCategory)?.name ?? '';

  const addLineToCart = (item: MenuItem, modifierNames: string[], unitPriceBaht: number) => {
    const lineId = cartLineId(item.id, modifierNames);
    setOrderLines((current) => {
      const existing = current.find((line) => line.id === lineId);
      if (existing) {
        return current.map((line) => (line.id === lineId ? { ...line, qty: line.qty + 1 } : line));
      }
      return [
        ...current,
        { id: lineId, name: itemName(item), unitPrice: unitPriceBaht, qty: 1, modifiers: modifierNames },
      ];
    });
  };

  const handleAdd = (item: MenuItem) => {
    // Items with modifier groups (spice level, protein, etc.) need a choice
    // screen first; plain items add straight to the cart like before.
    if (normalizeMenuOptions(item.options).length > 0) {
      setOptionsItem(item);
      return;
    }
    addLineToCart(item, [], item.price);
  };

  const handleConfirmOptions = (modifierNames: string[], unitPriceBaht: number) => {
    if (optionsItem) addLineToCart(optionsItem, modifierNames, unitPriceBaht);
    setOptionsItem(null);
  };

  const handleIncrement = (id: string) => {
    setOrderLines((current) =>
      current.map((line) => (line.id === id ? { ...line, qty: line.qty + 1 } : line))
    );
  };

  const handleDecrement = (id: string) => {
    const line = orderLines.find((l) => l.id === id);
    if (!line) return;
    if (line.qty > 1) {
      setOrderLines((current) =>
        current.map((l) => (l.id === id ? { ...l, qty: l.qty - 1 } : l))
      );
      return;
    }
    // Removing the line entirely — if it was already sent, void it in the
    // kitchen right away (waiting for the next Send would leave the bill
    // stuck if the cart empties out and Send disables).
    const sent = sentLines[id];
    setOrderLines((current) => current.filter((l) => l.id !== id));
    if (sent) {
      setSentLines((current) => {
        const { [id]: _gone, ...rest } = current;
        return rest;
      });
      voidOrder(sent.orderId).catch(() => {
        Alert.alert(t('alerts.errorTitle'), t('alerts.voidFailed'));
      });
    }
  };

  const handleOpenShift = async () => {
    setBusy(true);
    try {
      const cashSatang = Math.round((parseFloat(openingCash) || 0) * 100);
      const opened = await openShift(staffName.trim(), cashSatang);
      setShift(opened);
    } catch (e) {
      // 409 = a shift was opened elsewhere in the meantime — adopt it.
      const current = await getCurrentShift().catch(() => null);
      if (current) {
        setShift(current);
      } else {
        Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const ensureBill = async (): Promise<string> => {
    if (billId) return billId;
    const { bill } = await openBill(tableNo, { memberId: attachedMember?.id ?? null });
    setBillId(bill.bill_id);
    return bill.bill_id;
  };

  // Sync the cart to the kitchen: one cart line = one backend order row.
  // New lines are created at their full qty; lines whose qty changed since
  // the last send are PATCHed to the absolute qty (the backend adjusts the
  // bill total by the delta itself), so re-sending never duplicates.
  const submitPendingItems = async (bid: string) => {
    for (const line of orderLines) {
      const sent = sentLines[line.id];
      if (!sent) {
        const res = await addOrderItem(bid, {
          item_name: line.name,
          quantity: line.qty,
          unit_price: Math.round(line.unitPrice * 100),
          notes: line.modifiers.length > 0 ? line.modifiers.join(', ') : undefined,
        });
        setSentLines((current) => ({
          ...current,
          [line.id]: { orderId: res.order_id, qty: line.qty },
        }));
      } else if (sent.qty !== line.qty) {
        await setOrderQuantity(sent.orderId, line.qty);
        setSentLines((current) => ({ ...current, [line.id]: { ...sent, qty: line.qty } }));
      }
    }
  };

  const handleSendToKitchen = async () => {
    setBusy(true);
    try {
      const bid = await ensureBill();
      await submitPendingItems(bid);
      setStatsVersion((n) => n + 1);
      Alert.alert(t('alerts.sentToKitchenTitle'), t('alerts.sentToKitchenMessage'));
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // "Pay & Print" opens the payment method modal; the actual charge happens
  // in handleConfirmPayment once staff picks cash/card/promptpay.
  const handleOpenPayment = () => setShowPayment(true);

  const handleConfirmPayment = async (method: PaymentMethod, amountSatang: number) => {
    setBusy(true);
    try {
      const bid = await ensureBill();
      await submitPendingItems(bid);
      await payBill(bid, amountSatang, method);
      await printReceipt(bid).catch(() => {}); // best-effort — printing needs a local print bridge
      setShowPayment(false);
      Alert.alert(t('alerts.paymentCompleteTitle'), t('alerts.paymentCompleteMessage'));
      setOrderLines([]);
      setBillId(null);
      setSentLines({});
      setAttachedMember(null);
      setStatsVersion((n) => n + 1);
      clearCustomerSessionNote(bid); // walk-in session note is scoped to this visit only
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleCloseShift = async (closedBy: string, countedCashBaht: number, notes: string) => {
    setBusy(true);
    try {
      await closeShift(closedBy, Math.round(countedCashBaht * 100), notes);
      setShowCloseShift(false);
      setShift(null); // re-shows the open-shift overlay for the next shift
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleOpenTables = async () => {
    setShowTables(true);
    const bills = await listBills().catch(() => []);
    setOpenBillsList(bills.filter((b) => b.status === 'open'));
  };

  // Jumping to a different table's open bill replaces whatever's in the cart
  // now — same trade-off as editing the table number mid-cart already has.
  const switchToBill = async (bill: BillSummary) => {
    setShowTables(false);
    setTableNo(bill.table_no);
    setBillId(bill.id);
    // Not restored: the tablet doesn't currently fetch back which member (if
    // any) is attached to this bill server-side — it stays attached on the
    // backend, just not shown here until re-picked.
    setAttachedMember(null);
    const rows = await listOrders(bill.id).catch(() => []);
    const { lines, sent } = rowsToCart(rows);
    setOrderLines(lines);
    setSentLines(sent);
  };

  return (
    <View style={styles.screen}>
      <CategoryRail
        categories={railCategories}
        active={activeCategory}
        onSelect={setActiveCategory}
        onSettingsPress={() => setShowSettings(true)}
        onHomePress={() => setShowDashboard(true)}
        minimal={showDashboard}
      />

      {showDashboard ? (
        <View style={styles.dashboardArea}>
          <DashboardHome
            onStartSelling={() => setShowDashboard(false)}
            hasOpenShift={shift !== null}
            onOpenShift={() => setShowOpenShift(true)}
            onCloseShift={() => setShowCloseShift(true)}
          />
        </View>
      ) : (
      <>
      <View style={styles.center}>
        {shift ? (
          <TodayStrip
            refreshKey={statsVersion}
            onCloseShift={() => setShowCloseShift(true)}
          />
        ) : null}
        <View style={styles.centerHeader}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{headerTitle}</Text>
            {isMenuOffline && (
              <View style={styles.offlineBadge}>
                <Text style={styles.offlineBadgeText}>{t('menu.offline')}</Text>
              </View>
            )}
          </View>
          <Text style={styles.subtitle}>
            {t('menu.itemsAvailable', { count: filteredItems.length })}
          </Text>

          <View style={styles.searchBar}>
            <SearchIcon size={16} color={PosColors.textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('menu.searchPlaceholder')}
              placeholderTextColor={PosColors.textSecondary}
              style={styles.searchInput}
            />
          </View>
        </View>

        {loading ? (
          <View style={styles.centerMessage}>
            <Text style={styles.messageText}>{t('menu.loading')}</Text>
          </View>
        ) : error ? (
          <View style={styles.centerMessage}>
            <Text style={styles.messageText}>{t('menu.loadError')}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setReloadToken((n) => n + 1)}
              style={styles.retryButton}>
              <Text style={styles.retryButtonText}>{t('menu.retry')}</Text>
            </Pressable>
          </View>
        ) : (
          <FlatList
            data={filteredItems}
            key="menu-grid"
            keyExtractor={(item) => item.id}
            numColumns={3}
            columnWrapperStyle={styles.row}
            contentContainerStyle={styles.grid}
            renderItem={({ item }) => <MenuCard item={item} onAdd={handleAdd} />}
          />
        )}
      </View>

      <OrderPanel
        lines={orderLines}
        tableNo={tableNo}
        onChangeTable={setTableNo}
        tableLocked={billId !== null}
        billId={billId}
        attachedMember={attachedMember}
        onAttachMember={setAttachedMember}
        onIncrement={handleIncrement}
        onDecrement={handleDecrement}
        onSendToKitchen={handleSendToKitchen}
        onPay={handleOpenPayment}
        onOpenTables={handleOpenTables}
        busy={busy}
      />
      </>
      )}

      {!loading && !error && !shift && (!showDashboard || showOpenShift) ? (
        <View style={styles.shiftOverlay}>
          <View style={styles.shiftCard}>
            {showDashboard && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowOpenShift(false)}
                style={styles.shiftCardClose}>
                <Text style={styles.shiftCardCloseText}>{t('shift.cancel')}</Text>
              </Pressable>
            )}
            <Text style={styles.shiftTitle}>{t('shift.openTitle')}</Text>
            <TextInput
              value={staffName}
              onChangeText={setStaffName}
              placeholder={t('shift.staffName')}
              placeholderTextColor={PosColors.textSecondary}
              style={styles.shiftInput}
            />
            <TextInput
              value={openingCash}
              onChangeText={setOpeningCash}
              placeholder={t('shift.openingCash')}
              placeholderTextColor={PosColors.textSecondary}
              keyboardType="numeric"
              style={styles.shiftInput}
            />
            <Pressable
              accessibilityRole="button"
              disabled={!staffName.trim() || busy}
              onPress={handleOpenShift}
              style={[styles.shiftButton, (!staffName.trim() || busy) && styles.shiftButtonDisabled]}>
              <Text style={styles.shiftButtonText}>
                {busy ? t('shift.opening') : t('shift.openButton')}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <SettingsModal
        visible={showSettings}
        onClose={() => setShowSettings(false)}
        onCloseShift={() => {
          setShowSettings(false);
          setShowCloseShift(true);
        }}
      />

      <CloseShiftModal
        visible={showCloseShift}
        shift={shift}
        onClose={() => setShowCloseShift(false)}
        onConfirm={handleCloseShift}
        busy={busy}
      />

      <PaymentModal
        visible={showPayment}
        billId={billId}
        totalBaht={computeTotals(orderLines, taxRatePercent / 100, taxInclusive).total}
        attachedMember={attachedMember}
        onCancel={() => setShowPayment(false)}
        onConfirm={handleConfirmPayment}
        busy={busy}
      />

      <OpenTablesModal
        visible={showTables}
        bills={openBillsList}
        activeBillId={billId}
        onSelect={switchToBill}
        onClose={() => setShowTables(false)}
      />

      <ItemOptionsModal
        item={optionsItem}
        itemName={optionsItem ? itemName(optionsItem) : ''}
        onClose={() => setOptionsItem(null)}
        onConfirm={handleConfirmOptions}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: PosColors.background,
  },
  center: {
    flex: 1,
  },
  dashboardArea: {
    flex: 1,
  },
  centerHeader: {
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 12,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    color: PosColors.text,
    fontSize: 36,
    fontWeight: '800',
  },
  offlineBadge: {
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 999,
    backgroundColor: '#3a2f14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineBadgeText: {
    color: '#F5B84E',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  subtitle: {
    color: PosColors.textSecondary,
    fontSize: 18,
    marginBottom: 12,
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
    height: 48,
    maxWidth: 400,
  },
  searchInput: {
    flex: 1,
    color: PosColors.text,
    fontSize: 18,
  },
  grid: {
    paddingHorizontal: 28,
    paddingBottom: 24,
    gap: 16,
  },
  row: {
    gap: 16,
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
  shiftOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(6,8,16,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shiftCard: {
    width: 340,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 20,
    padding: 24,
    gap: 12,
  },
  shiftCardClose: {
    alignSelf: 'flex-end',
  },
  shiftCardCloseText: {
    color: PosColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  shiftTitle: {
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 4,
  },
  shiftInput: {
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    color: PosColors.text,
    fontSize: 14,
  },
  shiftButton: {
    height: 48,
    borderRadius: 14,
    backgroundColor: PosColors.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  shiftButtonDisabled: {
    opacity: 0.4,
  },
  shiftButtonText: {
    color: PosColors.background,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
