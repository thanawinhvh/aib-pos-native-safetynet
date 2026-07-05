import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Circle, Path, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import { useMoney } from '@/data/settings';
import {
  DeliveryOrder,
  DeliveryOrderStatus,
  listDeliveryOrders,
  listRiders,
  RiderStatus,
} from '@/data/delivery';

const ORDERS_POLL_MS = 20_000;
const RIDERS_POLL_MS = 15_000;

function BackIcon({ size = 20, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 5L8 12L15 19" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function RefreshIcon({ size = 18, color = PosColors.text }: { size?: number; color?: string }) {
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

function MapPinIcon({ size = 14, color = PosColors.textSecondary }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 21C12 21 5 14.5 5 9.5C5 5.9 8.1 3 12 3C15.9 3 19 5.9 19 9.5C19 14.5 12 21 12 21Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <Circle cx="12" cy="9.5" r="2.3" stroke={color} strokeWidth={1.8} />
    </Svg>
  );
}

function PhoneIcon({ size = 14, color = PosColors.textSecondary }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 4H9L10.5 8L8.5 9.5C9.2 11.3 10.7 12.8 12.5 13.5L14 11.5L18 13V17C18 18.1 17.1 19 16 19C9.9 18.6 5.4 14.1 5 8C5 8 5 4 5 4Z"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ClockIcon({ size = 12, color = PosColors.textMuted }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="8.5" stroke={color} strokeWidth={1.8} />
      <Path d="M12 7.5V12L15 14" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function MotorbikeIcon({ size = 14, color = PosColors.textSecondary }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="5.5" cy="17.5" r="2.8" stroke={color} strokeWidth={1.8} />
      <Circle cx="17.5" cy="17.5" r="2.8" stroke={color} strokeWidth={1.8} />
      <Path
        d="M5.5 17.5L9 11H14L16.5 15M9 11L7.5 8H5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M14 11L15.5 8H18.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

const STAGES: { key: DeliveryOrderStatus; color: string }[] = [
  { key: 'open', color: '#F59E0B' },
  { key: 'accepted', color: '#38BDF8' },
  { key: 'out_for_delivery', color: '#60A5FA' },
  { key: 'delivered', color: PosColors.green },
];

function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h`;
}

function mapsUrl(order: DeliveryOrder): string | null {
  if (order.lat != null && order.lng != null) {
    return `https://www.google.com/maps?q=${order.lat},${order.lng}`;
  }
  if (order.address) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.address)}`;
  }
  return null;
}

function OrderCard({ order }: { order: DeliveryOrder }) {
  const { t } = useTranslation();
  const money = useMoney();
  const url = mapsUrl(order);

  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.cardName} numberOfLines={1}>
          {order.customer_name || t('delivery.customerFallback')}
        </Text>
        <Text style={styles.cardTotal}>{money(order.total_baht)}</Text>
      </View>
      <View style={styles.cardMetaRow}>
        <ClockIcon />
        <Text style={styles.cardMetaText}>{timeAgo(order.created_at)}</Text>
      </View>
      {order.address ? (
        <View style={styles.cardMetaRow}>
          <MapPinIcon />
          <Text style={styles.cardAddress} numberOfLines={2}>
            {order.address}
          </Text>
        </View>
      ) : null}
      <View style={styles.cardActions}>
        {order.customer_phone ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL(`tel:${order.customer_phone}`)}
            style={styles.cardActionButton}>
            <PhoneIcon size={13} color={PosColors.text} />
            <Text style={styles.cardActionText}>{order.customer_phone}</Text>
          </Pressable>
        ) : null}
        {url ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL(url)}
            style={styles.cardActionButton}>
            <MapPinIcon size={13} color={PosColors.text} />
            <Text style={styles.cardActionText}>{t('delivery.map')}</Text>
          </Pressable>
        ) : null}
        {order.rider_id ? (
          <View style={styles.riderBadge}>
            <MotorbikeIcon size={13} color={PosColors.purple} />
            <Text style={styles.riderBadgeText}>#{order.rider_id.slice(-4)}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function OrdersTab({ reloadToken }: { reloadToken: number }) {
  const { t } = useTranslation();
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await listDeliveryOrders();
      setOrders(data);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      await load();
    };
    tick();
    const id = setInterval(tick, ORDERS_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [load, reloadToken]);

  if (loading) {
    return (
      <View style={styles.center}>
        <Text style={styles.centerText}>{t('delivery.loading')}</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.centerText}>{t('delivery.loadError')}</Text>
        <Pressable accessibilityRole="button" onPress={load} style={styles.retryButton}>
          <Text style={styles.retryText}>{t('delivery.retry')}</Text>
        </Pressable>
      </View>
    );
  }

  if (orders.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.centerText}>{t('delivery.empty')}</Text>
      </View>
    );
  }

  return (
    <ScrollView horizontal contentContainerStyle={styles.columns}>
      {STAGES.map((stage) => {
        const items = orders.filter((o) => o.status === stage.key);
        return (
          <View key={stage.key} style={styles.column}>
            <View style={[styles.stageHeader, { borderColor: stage.color }]}>
              <Text style={[styles.stageHeaderText, { color: stage.color }]}>
                {t(`delivery.stage.${stage.key}`)}
              </Text>
              <Text style={[styles.stageHeaderCount, { color: stage.color }]}>{items.length}</Text>
            </View>
            <ScrollView contentContainerStyle={styles.columnList}>
              {items.map((order) => (
                <OrderCard key={order.id} order={order} />
              ))}
            </ScrollView>
          </View>
        );
      })}
    </ScrollView>
  );
}

function RidersTab() {
  const { t } = useTranslation();
  const [riders, setRiders] = useState<RiderStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    try {
      setRiders(await listRiders());
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      await load();
    };
    tick();
    const id = setInterval(tick, RIDERS_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [load]);

  const onlineCount = riders.filter((r) => r.online).length;
  // Rider app link is shown as plain selectable text rather than a generated
  // QR image — a QR library would be a new dependency for a "nice to have"
  // onboarding aid, not core to order tracking.
  const riderAppUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/rider` : '/rider';

  return (
    <ScrollView contentContainerStyle={styles.ridersContent}>
      <View style={styles.riderAppCard}>
        <Text style={styles.riderAppTitle}>{t('delivery.riderAppTitle')}</Text>
        <Text style={styles.riderAppUrl} selectable>
          {riderAppUrl}
        </Text>
        <Text style={styles.riderAppHint}>{t('delivery.riderAppHint')}</Text>
        {onlineCount > 0 ? (
          <View style={styles.onlinePill}>
            <View style={styles.onlineDot} />
            <Text style={styles.onlinePillText}>
              {t('delivery.onlineNow', { count: onlineCount })}
            </Text>
          </View>
        ) : null}
      </View>

      {loading ? (
        <Text style={styles.centerText}>{t('delivery.loading')}</Text>
      ) : error ? (
        <View style={{ gap: 12 }}>
          <Text style={styles.centerText}>{t('delivery.loadError')}</Text>
          <Pressable accessibilityRole="button" onPress={load} style={styles.retryButton}>
            <Text style={styles.retryText}>{t('delivery.retry')}</Text>
          </Pressable>
        </View>
      ) : riders.length === 0 ? (
        <Text style={styles.centerText}>{t('delivery.ridersEmpty')}</Text>
      ) : (
        riders.map((rider) => (
          <View key={rider.id} style={styles.riderRow}>
            <View style={[styles.riderDot, rider.online && styles.riderDotOnline]} />
            <View style={styles.riderRowInfo}>
              <Text style={styles.riderName}>{rider.name}</Text>
              <Text style={styles.riderStatusText}>
                {rider.online ? t('delivery.online') : t('delivery.offline')}
              </Text>
            </View>
            <View style={styles.riderDelivered}>
              <MotorbikeIcon size={13} />
              <Text style={styles.riderDeliveredText}>{rider.delivered_today}</Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

export default function DeliveryScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'orders' | 'riders'>('orders');
  const [reloadToken, setReloadToken] = useState(0);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('delivery.back')}
          onPress={() => router.back()}
          style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{t('delivery.title')}</Text>
        <View style={styles.tabRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setTab('orders')}
            style={[styles.tabButton, tab === 'orders' && styles.tabButtonActive]}>
            <Text style={[styles.tabButtonText, tab === 'orders' && styles.tabButtonTextActive]}>
              {t('delivery.tabOrders')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setTab('riders')}
            style={[styles.tabButton, tab === 'riders' && styles.tabButtonActive]}>
            <Text style={[styles.tabButtonText, tab === 'riders' && styles.tabButtonTextActive]}>
              {t('delivery.tabRiders')}
            </Text>
          </Pressable>
        </View>
        {tab === 'orders' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('delivery.refresh')}
            onPress={() => setReloadToken((n) => n + 1)}
            style={styles.iconButton}>
            <RefreshIcon />
          </Pressable>
        )}
      </View>

      {tab === 'orders' ? <OrdersTab reloadToken={reloadToken} /> : <RidersTab />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PosColors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 16,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: PosColors.text, fontSize: 26, fontWeight: '800', marginRight: 8 },
  tabRow: { flexDirection: 'row', gap: 8, flex: 1 },
  tabButton: {
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonActive: { backgroundColor: PosColors.purple, borderColor: PosColors.purple },
  tabButtonText: { color: PosColors.textSecondary, fontSize: 14, fontWeight: '700' },
  tabButtonTextActive: { color: PosColors.text },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  centerText: { color: PosColors.textSecondary, fontSize: 16, textAlign: 'center' },
  retryButton: {
    alignSelf: 'center',
    backgroundColor: PosColors.purple,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryText: { color: PosColors.text, fontSize: 14, fontWeight: '700' },
  columns: { flexDirection: 'row', gap: 16, paddingHorizontal: 24, paddingBottom: 24 },
  column: { width: 260, gap: 10 },
  stageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  stageHeaderText: { fontSize: 14, fontWeight: '800' },
  stageHeaderCount: { fontSize: 14, fontWeight: '800', opacity: 0.8 },
  columnList: { gap: 10, paddingBottom: 8 },
  card: {
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardName: { flex: 1, color: PosColors.text, fontSize: 15, fontWeight: '700' },
  cardTotal: { color: PosColors.purple, fontSize: 15, fontWeight: '800' },
  cardMetaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  cardMetaText: { color: PosColors.textMuted, fontSize: 12 },
  cardAddress: { flex: 1, color: PosColors.textSecondary, fontSize: 13 },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  cardActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: PosColors.surfaceElevated,
  },
  cardActionText: { color: PosColors.text, fontSize: 12, fontWeight: '600' },
  riderBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: PosColors.purple + '22',
  },
  riderBadgeText: { color: PosColors.purple, fontSize: 12, fontWeight: '700' },
  ridersContent: { padding: 24, gap: 10 },
  riderAppCard: {
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 16,
    padding: 18,
    gap: 6,
    marginBottom: 8,
  },
  riderAppTitle: { color: PosColors.text, fontSize: 16, fontWeight: '800' },
  riderAppUrl: { color: PosColors.purple, fontSize: 14, fontWeight: '600' },
  riderAppHint: { color: PosColors.textMuted, fontSize: 13 },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 999,
    backgroundColor: PosColors.chefPickBg,
  },
  onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: PosColors.chefPickText },
  onlinePillText: { color: PosColors.chefPickText, fontSize: 12, fontWeight: '700' },
  riderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  riderDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: PosColors.textMuted },
  riderDotOnline: { backgroundColor: PosColors.green },
  riderRowInfo: { flex: 1, gap: 2 },
  riderName: { color: PosColors.text, fontSize: 16, fontWeight: '700' },
  riderStatusText: { color: PosColors.textSecondary, fontSize: 13 },
  riderDelivered: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  riderDeliveredText: { color: PosColors.textSecondary, fontSize: 13, fontWeight: '700' },
});
