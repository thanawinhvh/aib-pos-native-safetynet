import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import {
  getOrCreateTableQrToken,
  getRestaurantInfo,
  regenerateTableQrToken,
  RestaurantInfo,
  TableQrToken,
} from '@/data/settings';

type Mode = 'restaurant' | 'table';

// Confirmed with the user (2026-07-06): customer-facing links use aibpos.app,
// not the restaurant's old custom domain — see /m/:slug in aib_v2's PublicMenu.tsx.
const CUSTOMER_BASE_URL = 'https://aibpos.app';

// No QR-encoding library is installed (and this sandbox can't npm install one)
// — renders the code via a public QR-image service instead of a native
// dependency. The plain URL text below is the fallback if that image can't
// load (e.g. this screen's own network hiccups, not the customer's).
function qrImageUrl(data: string): string {
  return `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(data)}`;
}

function BackIcon({ size = 20, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 5L8 12L15 19" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export default function QrMenuScreen() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>('restaurant');

  const [info, setInfo] = useState<RestaurantInfo | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError(false);
    getRestaurantInfo()
      .then(setInfo)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const menuUrl = info ? `${CUSTOMER_BASE_URL}/m/${info.slug}` : null;

  const [tableLabel, setTableLabel] = useState('');
  const [tableToken, setTableToken] = useState<TableQrToken | null>(null);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);

  const showTableQr = async () => {
    const label = tableLabel.trim();
    if (!label) {
      setTableError(t('qrMenu.tableLabelRequired'));
      return;
    }
    setTableLoading(true);
    setTableError(null);
    try {
      setTableToken(await getOrCreateTableQrToken(label));
    } catch (err) {
      setTableError(err instanceof Error ? err.message : String(err));
    } finally {
      setTableLoading(false);
    }
  };

  const regenerateTableQr = async () => {
    const label = tableLabel.trim();
    if (!label) return;
    setTableLoading(true);
    setTableError(null);
    try {
      setTableToken(await regenerateTableQrToken(label));
    } catch (err) {
      setTableError(err instanceof Error ? err.message : String(err));
    } finally {
      setTableLoading(false);
    }
  };

  const tableUrl = tableToken ? `${CUSTOMER_BASE_URL}/m/${tableToken.slug}?t=${tableToken.token}` : null;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.iconButton}>
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{t('qrMenu.title')}</Text>
      </View>

      <View style={styles.modeRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('restaurant')}
          style={[styles.modeButton, mode === 'restaurant' && styles.modeButtonActive]}>
          <Text style={[styles.modeButtonText, mode === 'restaurant' && styles.modeButtonTextActive]}>
            {t('qrMenu.modeRestaurant')}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('table')}
          style={[styles.modeButton, mode === 'table' && styles.modeButtonActive]}>
          <Text style={[styles.modeButtonText, mode === 'table' && styles.modeButtonTextActive]}>
            {t('qrMenu.modeTable')}
          </Text>
        </Pressable>
      </View>

      {mode === 'restaurant' ? (
        <View style={styles.center}>
          {loading ? (
            <Text style={styles.statusText}>{t('qrMenu.loading')}</Text>
          ) : error || !info || !menuUrl ? (
            <>
              <Text style={styles.statusText}>{t('qrMenu.error')}</Text>
              <Pressable accessibilityRole="button" onPress={load} style={styles.retryButton}>
                <Text style={styles.retryButtonText}>{t('qrMenu.retry')}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.restaurantName}>{info.name}</Text>
              <Text style={styles.scanPrompt}>{t('qrMenu.scanPrompt')}</Text>
              <View style={styles.qrCard}>
                <Image source={{ uri: qrImageUrl(menuUrl) }} style={styles.qrImage} contentFit="contain" />
              </View>
              <Text style={styles.urlText} selectable numberOfLines={1}>
                {menuUrl}
              </Text>
            </>
          )}
        </View>
      ) : (
        <View style={styles.center}>
          <View style={styles.tableInputRow}>
            <TextInput
              value={tableLabel}
              onChangeText={setTableLabel}
              onSubmitEditing={showTableQr}
              placeholder={t('qrMenu.tableLabelPlaceholder')}
              placeholderTextColor={PosColors.textMuted}
              style={styles.tableInput}
            />
            <Pressable accessibilityRole="button" onPress={showTableQr} style={styles.retryButton}>
              <Text style={styles.retryButtonText}>{t('qrMenu.showButton')}</Text>
            </Pressable>
          </View>

          {tableLoading ? (
            <Text style={styles.statusText}>{t('qrMenu.loading')}</Text>
          ) : tableError ? (
            <Text style={styles.statusText}>{tableError}</Text>
          ) : tableToken && tableUrl ? (
            <>
              <Text style={styles.restaurantName}>{t('qrMenu.tableHeading', { label: tableLabel.trim() })}</Text>
              <Text style={styles.scanPrompt}>{t('qrMenu.scanPrompt')}</Text>
              <View style={styles.qrCard}>
                <Image source={{ uri: qrImageUrl(tableUrl) }} style={styles.qrImage} contentFit="contain" />
              </View>
              <Text style={styles.urlText} selectable numberOfLines={1}>
                {tableUrl}
              </Text>
              <Pressable accessibilityRole="button" onPress={regenerateTableQr} style={styles.regenerateButton}>
                <Text style={styles.regenerateButtonText}>{t('qrMenu.regenerate')}</Text>
              </Pressable>
              <Text style={styles.regenerateCaption}>{t('qrMenu.regenerateCaption')}</Text>
            </>
          ) : null}
        </View>
      )}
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
  iconButton: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { flex: 1, color: PosColors.text, fontSize: 26, fontWeight: '800' },
  modeRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 24, marginBottom: 8 },
  modeButton: {
    height: 40, paddingHorizontal: 18, borderRadius: 12,
    backgroundColor: PosColors.surface, borderWidth: 1, borderColor: PosColors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  modeButtonActive: { backgroundColor: PosColors.purple, borderColor: PosColors.purple },
  modeButtonText: { color: PosColors.textSecondary, fontSize: 14, fontWeight: '700' },
  modeButtonTextActive: { color: PosColors.text },
  tableInputRow: { flexDirection: 'row', gap: 10, width: 340 },
  tableInput: {
    flex: 1, height: 48, borderRadius: 12, borderWidth: 1, borderColor: PosColors.border,
    backgroundColor: PosColors.surface, paddingHorizontal: 14,
    color: PosColors.text, fontSize: 15,
  },
  regenerateButton: {
    borderRadius: 999, borderWidth: 1, borderColor: PosColors.border,
    paddingHorizontal: 20, paddingVertical: 10, marginTop: 4,
  },
  regenerateButtonText: { color: PosColors.textSecondary, fontSize: 13, fontWeight: '700' },
  regenerateCaption: { color: PosColors.textMuted, fontSize: 12, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 40 },
  statusText: { color: PosColors.textSecondary, fontSize: 16, textAlign: 'center' },
  retryButton: {
    backgroundColor: PosColors.purple, borderRadius: 999,
    paddingHorizontal: 24, paddingVertical: 12,
  },
  retryButtonText: { color: PosColors.text, fontSize: 15, fontWeight: '800' },
  restaurantName: { color: PosColors.text, fontSize: 24, fontWeight: '800', textAlign: 'center' },
  scanPrompt: { color: PosColors.textSecondary, fontSize: 16, textAlign: 'center' },
  qrCard: {
    width: 340, height: 340, borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center',
    padding: 10,
  },
  qrImage: { width: 320, height: 320 },
  urlText: { color: PosColors.textMuted, fontSize: 14 },
});
