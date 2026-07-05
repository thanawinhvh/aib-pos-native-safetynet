import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import { CurrentDisplayOrder, fetchCurrentDisplayOrder } from '@/data/display';
import { useMoney } from '@/data/settings';

const POLL_INTERVAL_MS = 3000;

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

/**
 * Customer-facing kiosk screen for a second device across the counter: big
 * type, no interaction. Unlike the staff pages there is no retry button —
 * the poll never stops, so a dropped connection self-heals on the next tick
 * and the customer just sees a quiet "reconnecting" pill in the corner.
 */
export default function CustomerDisplayScreen() {
  const { t } = useTranslation();
  const money = useMoney();
  const [order, setOrder] = useState<CurrentDisplayOrder | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const current = await fetchCurrentDisplayOrder();
        if (!cancelled) {
          setOrder(current);
          setOffline(false);
        }
      } catch {
        if (!cancelled) setOffline(true);
      }
    };
    load();
    const interval = setInterval(load, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const exit = () => {
    // The kiosk device may open this route directly with no stack behind it.
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <View style={styles.screen}>
      {order == null ? (
        <View style={styles.centerFill}>
          <Text style={styles.mutedMessage}>
            {t(offline ? 'customerDisplay.reconnecting' : 'customerDisplay.connecting')}
          </Text>
        </View>
      ) : order.bill_id == null ? (
        <View style={styles.centerFill}>
          <Text style={styles.welcome}>{t('customerDisplay.welcome')}</Text>
          <Text style={styles.mutedMessage}>{t('customerDisplay.idleMessage')}</Text>
        </View>
      ) : (
        <>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>{t('customerDisplay.title')}</Text>
            <Text style={styles.tableNo}>{t('customerDisplay.table', { n: order.tableNo ?? '-' })}</Text>
          </View>
          <FlatList
            data={order.items ?? []}
            keyExtractor={(item, index) => `${index}-${item.name}`}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            ListEmptyComponent={
              <Text style={styles.emptyOrder}>{t('customerDisplay.emptyOrder')}</Text>
            }
            renderItem={({ item }) => (
              <View style={styles.itemRow}>
                <Text style={styles.itemQty}>{item.qty}×</Text>
                <Text style={styles.itemName} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={styles.itemPrice}>{money(item.price / 100)}</Text>
              </View>
            )}
          />
          <View style={styles.totalBar}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>{t('customerDisplay.totalLabel')}</Text>
              <Text style={styles.totalValue}>{money((order.total ?? 0) / 100)}</Text>
            </View>
          </View>
        </>
      )}

      {offline && order != null && (
        <View style={styles.offlinePill}>
          <Text style={styles.offlineText}>{t('customerDisplay.reconnecting')}</Text>
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('customerDisplay.exit')}
        onPress={exit}
        hitSlop={12}
        style={styles.exitButton}>
        <ArrowLeftIcon size={16} color={PosColors.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PosColors.background,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    paddingHorizontal: 48,
  },
  welcome: {
    color: PosColors.text,
    fontSize: 64,
    fontWeight: '800',
    textAlign: 'center',
  },
  mutedMessage: {
    color: PosColors.textSecondary,
    fontSize: 24,
    textAlign: 'center',
  },
  header: {
    alignItems: 'center',
    paddingTop: 32,
    paddingBottom: 12,
    paddingHorizontal: 48,
    gap: 6,
  },
  headerTitle: {
    color: PosColors.textSecondary,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  tableNo: {
    color: PosColors.text,
    fontSize: 44,
    fontWeight: '800',
  },
  list: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 800,
  },
  listContent: {
    paddingHorizontal: 48,
    paddingVertical: 12,
  },
  separator: {
    height: 1,
    backgroundColor: PosColors.border,
  },
  emptyOrder: {
    color: PosColors.textMuted,
    fontSize: 24,
    textAlign: 'center',
    paddingVertical: 48,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingVertical: 16,
  },
  itemQty: {
    color: PosColors.purple,
    fontSize: 28,
    fontWeight: '800',
    minWidth: 64,
    fontVariant: ['tabular-nums'],
  },
  itemName: {
    flex: 1,
    color: PosColors.text,
    fontSize: 30,
    fontWeight: '700',
  },
  itemPrice: {
    color: PosColors.textSecondary,
    fontSize: 28,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  totalBar: {
    borderTopWidth: 1,
    borderTopColor: PosColors.border,
    backgroundColor: PosColors.rail,
    paddingVertical: 24,
    paddingHorizontal: 48,
  },
  totalRow: {
    width: '100%',
    maxWidth: 800,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    color: PosColors.textSecondary,
    fontSize: 30,
    fontWeight: '700',
  },
  totalValue: {
    color: PosColors.green,
    fontSize: 60,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  offlinePill: {
    position: 'absolute',
    top: 16,
    right: 16,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  offlineText: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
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
