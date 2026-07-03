import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { CategoryRail } from '@/components/pos/category-rail';
import { SearchIcon } from '@/components/pos/icons';
import { MenuCard } from '@/components/pos/menu-card';
import { OrderPanel } from '@/components/pos/order-panel';
import { PosColors } from '@/constants/theme';
import { fetchCategories, fetchMenu, MenuCategory, MenuItem } from '@/data/menu';
import {
  addOrderItem,
  computeTotals,
  listBills,
  listOrders,
  openBill,
  OrderLine,
  payBill,
  printReceipt,
  setOrderQuantity,
  voidOrder,
} from '@/data/order';
import { getCurrentShift, openShift, Shift } from '@/data/shift';
import { SupportedLanguage } from '@/i18n';

const DEFAULT_TABLE_NO = '12';
const ALL_CATEGORY_ID = 'all';

export default function PosScreen() {
  const { t, i18n } = useTranslation();
  const currentLanguage = i18n.language as SupportedLanguage;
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

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(false);
      try {
        const [menuData, categoryData, currentShift] = await Promise.all([
          fetchMenu(),
          fetchCategories(),
          getCurrentShift(),
        ]);
        if (cancelled) return;
        setMenu(menuData);
        setCategories(categoryData);
        setShift(currentShift);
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
      setOrderLines(
        rows.map((r) => ({
          id: r.id,
          name: r.item_name,
          unitPrice: r.unit_price / 100,
          qty: r.quantity,
          modifiers: r.notes ? [r.notes] : [],
        }))
      );
      setSentLines(
        Object.fromEntries(rows.map((r) => [r.id, { orderId: r.id, qty: r.quantity }]))
      );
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

  const handleAdd = (item: MenuItem) => {
    setOrderLines((current) => {
      const existing = current.find((line) => line.id === item.id);
      if (existing) {
        return current.map((line) =>
          line.id === item.id ? { ...line, qty: line.qty + 1 } : line
        );
      }
      return [
        ...current,
        {
          id: item.id,
          name: itemName(item),
          unitPrice: item.price,
          qty: 1,
          modifiers: [],
        },
      ];
    });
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
    const { bill } = await openBill(tableNo);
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
      Alert.alert(t('alerts.sentToKitchenTitle'), t('alerts.sentToKitchenMessage'));
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handlePay = async () => {
    setBusy(true);
    try {
      const bid = await ensureBill();
      await submitPendingItems(bid);
      const { total } = computeTotals(orderLines);
      await payBill(bid, Math.round(total * 100));
      await printReceipt(bid).catch(() => {}); // best-effort — printing needs a local print bridge
      Alert.alert(t('alerts.paymentCompleteTitle'), t('alerts.paymentCompleteMessage'));
      setOrderLines([]);
      setBillId(null);
      setSentLines({});
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <CategoryRail categories={railCategories} active={activeCategory} onSelect={setActiveCategory} />

      <View style={styles.center}>
        <View style={styles.centerHeader}>
          <Text style={styles.title}>{headerTitle}</Text>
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
        onIncrement={handleIncrement}
        onDecrement={handleDecrement}
        onSendToKitchen={handleSendToKitchen}
        onPay={handlePay}
        busy={busy}
      />

      {!loading && !error && !shift ? (
        <View style={styles.shiftOverlay}>
          <View style={styles.shiftCard}>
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
  centerHeader: {
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 12,
    gap: 4,
  },
  title: {
    color: PosColors.text,
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    color: PosColors.textSecondary,
    fontSize: 14,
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
    height: 44,
    maxWidth: 360,
  },
  searchInput: {
    flex: 1,
    color: PosColors.text,
    fontSize: 14,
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
