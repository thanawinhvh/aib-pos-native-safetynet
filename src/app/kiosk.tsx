import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { CheckIcon, MinusIcon, PlusIcon } from '@/components/pos/icons';
import { ItemOptionsModal } from '@/components/pos/item-options-modal';
import { MenuCard } from '@/components/pos/menu-card';
import { PosColors } from '@/constants/theme';
import { fetchCategories, fetchMenu, MenuCategory, MenuItem } from '@/data/menu';
import { normalizeMenuOptions } from '@/data/menu-options';
import { addOrderItem, computeTotals, lineTotal, openBill, OrderLine } from '@/data/order';
import { useMoney, useTaxInclusive, useTaxRatePercent } from '@/data/settings';
import { SupportedLanguage } from '@/i18n';

const ALL_CATEGORY_ID = 'all';
// Not a real table — a fixed, recognizable label so staff see "Kiosk" rather
// than a blank/garbage table number in Bills/Kitchen. table_no is plain text
// (no FK to restaurant_tables), so this is safe.
const KIOSK_TABLE_LABEL = 'Kiosk';
const RESET_DELAY_MS = 12_000;

function ExitIcon({ size = 22, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M15 4.5L6.5 12L15 19.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function cartLineId(itemId: string, modifierNames: string[]): string {
  return modifierNames.length === 0 ? itemId : `${itemId}::${[...modifierNames].sort().join('|')}`;
}

type PlacedOrder = { name: string; total: number };

// Public, unattended self-order screen — a customer browses the menu, builds
// a cart, and taps "Place Order" to send it straight to the kitchen (same
// openBill+addOrderItem path staff use). Deliberately does NOT take payment
// here: there's no way for this app to verify an unattended payment actually
// happened, so kiosk orders are paid at the counter afterward, same as a
// walk-in staff would ring up — this keeps money-handling exactly where it
// already safely lives.
export default function KioskScreen() {
  const { t, i18n } = useTranslation();
  const currentLanguage = i18n.language as SupportedLanguage;
  const money = useMoney();
  const taxRatePercent = useTaxRatePercent();
  const taxInclusive = useTaxInclusive();

  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [activeCategory, setActiveCategory] = useState<string>(ALL_CATEGORY_ID);
  const [cart, setCart] = useState<OrderLine[]>([]);
  const [optionsItem, setOptionsItem] = useState<MenuItem | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [placing, setPlacing] = useState(false);
  const [placedOrder, setPlacedOrder] = useState<PlacedOrder | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(false);
      try {
        const [menuData, categoryData] = await Promise.all([fetchMenu(), fetchCategories()]);
        if (cancelled) return;
        setMenu(menuData);
        setCategories(categoryData);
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

  // Confirmation screen auto-returns to browsing for the next customer —
  // this is an unattended public terminal, nobody's there to tap "done".
  useEffect(() => {
    if (!placedOrder) return;
    const id = setTimeout(() => setPlacedOrder(null), RESET_DELAY_MS);
    return () => clearTimeout(id);
  }, [placedOrder]);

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
    if (activeCategory === ALL_CATEGORY_ID) return menu;
    const activeCategoryName = categories.find((category) => category.id === activeCategory)?.name;
    return menu.filter((item) => item.category === activeCategoryName);
  }, [menu, categories, activeCategory]);

  const addLineToCart = (item: MenuItem, modifierNames: string[], unitPriceBaht: number) => {
    const lineId = cartLineId(item.id, modifierNames);
    setCart((current) => {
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
    setCart((current) => current.map((line) => (line.id === id ? { ...line, qty: line.qty + 1 } : line)));
  };

  const handleDecrement = (id: string) => {
    const line = cart.find((l) => l.id === id);
    if (!line) return;
    if (line.qty > 1) {
      setCart((current) => current.map((l) => (l.id === id ? { ...l, qty: l.qty - 1 } : l)));
    } else {
      setCart((current) => current.filter((l) => l.id !== id));
    }
  };

  const { total } = computeTotals(cart, taxRatePercent / 100, taxInclusive);
  const canPlaceOrder = cart.length > 0 && customerName.trim().length > 0 && !placing;

  const handlePlaceOrder = async () => {
    if (!canPlaceOrder) return;
    setPlacing(true);
    try {
      const { bill } = await openBill(KIOSK_TABLE_LABEL, { customerName: customerName.trim() });
      for (const line of cart) {
        await addOrderItem(bill.bill_id, {
          item_name: line.name,
          quantity: line.qty,
          unit_price: Math.round(line.unitPrice * 100),
          notes: line.modifiers.length > 0 ? line.modifiers.join(', ') : undefined,
        });
      }
      setPlacedOrder({ name: customerName.trim(), total });
      setCart([]);
      setCustomerName('');
    } catch (e) {
      Alert.alert(t('kiosk.orderFailedTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setPlacing(false);
    }
  };

  const exit = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  if (placedOrder) {
    return (
      <View style={styles.screen}>
        <View style={styles.confirmFill}>
          <View style={styles.confirmBadge}>
            <CheckIcon size={40} color={PosColors.background} />
          </View>
          <Text style={styles.confirmTitle}>{t('kiosk.orderPlaced')}</Text>
          <Text style={styles.confirmName}>{placedOrder.name}</Text>
          <Text style={styles.confirmTotal}>{money(placedOrder.total)}</Text>
          <Text style={styles.confirmNote}>{t('kiosk.payAtCounter')}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('kiosk.exit')}
          onPress={exit}
          hitSlop={12}
          style={styles.exitButton}>
          <ExitIcon size={16} color={PosColors.textMuted} />
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.body}>
        <View style={styles.menuPane}>
          <Text style={styles.title}>{t('kiosk.title')}</Text>

          <ScrollView
            horizontal
            style={styles.categoryRow}
            contentContainerStyle={styles.categoryRowContent}
            showsHorizontalScrollIndicator={false}>
            {railCategories.map((category) => {
              const active = category.id === activeCategory;
              return (
                <Pressable
                  key={category.id}
                  accessibilityRole="button"
                  onPress={() => setActiveCategory(category.id)}
                  style={[styles.categoryPill, active && styles.categoryPillActive]}>
                  <Text style={[styles.categoryPillText, active && styles.categoryPillTextActive]}>
                    {category.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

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
              key="kiosk-grid"
              keyExtractor={(item) => item.id}
              numColumns={3}
              columnWrapperStyle={styles.row}
              contentContainerStyle={styles.grid}
              renderItem={({ item }) => <MenuCard item={item} onAdd={handleAdd} />}
            />
          )}
        </View>

        <View style={styles.cartPane}>
          <Text style={styles.cartTitle}>{t('kiosk.yourOrder')}</Text>
          <TextInput
            value={customerName}
            onChangeText={setCustomerName}
            placeholder={t('kiosk.namePlaceholder')}
            placeholderTextColor={PosColors.textSecondary}
            style={styles.nameInput}
          />

          <ScrollView style={styles.cartList} contentContainerStyle={styles.cartListContent}>
            {cart.length === 0 ? (
              <Text style={styles.emptyCart}>{t('kiosk.emptyCart')}</Text>
            ) : (
              cart.map((line) => (
                <View key={line.id} style={styles.cartRow}>
                  <View style={styles.cartRowInfo}>
                    <Text style={styles.cartRowName}>{line.name}</Text>
                    {line.modifiers.length > 0 && (
                      <Text style={styles.cartRowModifiers}>{line.modifiers.join(', ')}</Text>
                    )}
                    <Text style={styles.cartRowPrice}>{money(lineTotal(line.unitPrice, line.qty))}</Text>
                  </View>
                  <View style={styles.stepper}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('accessibility.decreaseQuantity', { name: line.name })}
                      onPress={() => handleDecrement(line.id)}
                      style={[styles.stepperButton, styles.stepperButtonMinus]}>
                      <MinusIcon size={14} color={PosColors.text} />
                    </Pressable>
                    <Text style={styles.qty}>{line.qty}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('accessibility.increaseQuantity', { name: line.name })}
                      onPress={() => handleIncrement(line.id)}
                      style={[styles.stepperButton, styles.stepperButtonPlus]}>
                      <PlusIcon size={14} color={PosColors.text} />
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </ScrollView>

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>{t('order.total')}</Text>
            <Text style={styles.totalValue}>{money(total)}</Text>
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={!canPlaceOrder}
            onPress={handlePlaceOrder}
            style={[styles.placeOrderButton, !canPlaceOrder && styles.placeOrderButtonDisabled]}>
            <Text style={styles.placeOrderButtonText}>
              {placing ? t('kiosk.placing') : t('kiosk.placeOrderButton')}
            </Text>
          </Pressable>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('kiosk.exit')}
        onPress={exit}
        hitSlop={12}
        style={styles.exitButton}>
        <ExitIcon size={16} color={PosColors.textMuted} />
      </Pressable>

      <ItemOptionsModal
        item={optionsItem}
        itemName={optionsItem ? itemName(optionsItem) : ''}
        onClose={() => setOptionsItem(null)}
        onConfirm={handleConfirmOptions}
      />
    </View>
  );
}

const CART_WIDTH = 400;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PosColors.background,
  },
  body: {
    flex: 1,
    flexDirection: 'row',
  },
  menuPane: {
    flex: 1,
    padding: 28,
  },
  title: {
    color: PosColors.text,
    fontSize: 30,
    fontWeight: '800',
    marginBottom: 16,
  },
  categoryRow: {
    flexGrow: 0,
    height: 52,
    marginBottom: 12,
  },
  categoryRowContent: {
    gap: 10,
    alignItems: 'center',
  },
  categoryPill: {
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 999,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryPillActive: {
    backgroundColor: PosColors.purple,
    borderColor: PosColors.purple,
  },
  categoryPillText: {
    color: PosColors.textSecondary,
    fontSize: 15,
    fontWeight: '700',
  },
  categoryPillTextActive: {
    color: PosColors.text,
  },
  grid: {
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
  cartPane: {
    width: CART_WIDTH,
    backgroundColor: PosColors.surface,
    borderLeftWidth: 1,
    borderLeftColor: PosColors.border,
    padding: 20,
    gap: 12,
  },
  cartTitle: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  nameInput: {
    height: 48,
    borderRadius: 12,
    paddingHorizontal: 16,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    color: PosColors.text,
    fontSize: 16,
  },
  cartList: {
    flex: 1,
  },
  cartListContent: {
    gap: 14,
    paddingVertical: 4,
  },
  emptyCart: {
    color: PosColors.textMuted,
    fontSize: 15,
    textAlign: 'center',
    paddingVertical: 24,
  },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: PosColors.border,
    paddingBottom: 12,
  },
  cartRowInfo: {
    flex: 1,
    gap: 2,
    paddingRight: 10,
  },
  cartRowName: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  cartRowModifiers: {
    color: PosColors.textSecondary,
    fontSize: 13,
  },
  cartRowPrice: {
    color: PosColors.green,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonMinus: {
    backgroundColor: PosColors.surfaceElevated,
  },
  stepperButtonPlus: {
    backgroundColor: PosColors.purple,
  },
  qty: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
    minWidth: 22,
    textAlign: 'center',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: PosColors.border,
    paddingTop: 14,
  },
  totalLabel: {
    color: PosColors.textSecondary,
    fontSize: 18,
    fontWeight: '700',
  },
  totalValue: {
    color: PosColors.text,
    fontSize: 26,
    fontWeight: '800',
  },
  placeOrderButton: {
    height: 58,
    borderRadius: 14,
    backgroundColor: PosColors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeOrderButtonDisabled: {
    opacity: 0.4,
  },
  placeOrderButtonText: {
    color: PosColors.background,
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  confirmFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingHorizontal: 48,
  },
  confirmBadge: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: PosColors.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  confirmTitle: {
    color: PosColors.text,
    fontSize: 40,
    fontWeight: '800',
    textAlign: 'center',
  },
  confirmName: {
    color: PosColors.textSecondary,
    fontSize: 22,
    fontWeight: '700',
  },
  confirmTotal: {
    color: PosColors.green,
    fontSize: 48,
    fontWeight: '800',
  },
  confirmNote: {
    color: PosColors.textMuted,
    fontSize: 18,
    textAlign: 'center',
    marginTop: 8,
  },
  exitButton: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    opacity: 0.6,
  },
});
