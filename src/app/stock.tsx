import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import { fetchCategories, fetchMenu, MenuCategory, MenuItem, patchMenuItem } from '@/data/menu';

type IconProps = { size?: number; color?: string };

function BackIcon({ size = 20, color = PosColors.text }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 5L8 12L15 19" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function MinusIcon({ size = 18, color = PosColors.text }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M5 12H19" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function PlusIcon({ size = 18, color = PosColors.text }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 5V19M5 12H19" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

type StockRow = MenuItem & { pendingStock: number | null; saving: boolean };

export default function StockScreen() {
  const { t } = useTranslation();
  const [items, setItems] = useState<StockRow[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [countMode, setCountMode] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const [menuData, catData] = await Promise.all([fetchMenu(), fetchCategories()]);
      setItems(menuData.map((item) => ({ ...item, pendingStock: item.stock, saving: false })));
      setCategories(catData);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const adjust = (id: string, delta: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const current = item.pendingStock ?? 0;
        return { ...item, pendingStock: Math.max(0, current + delta) };
      })
    );
  };

  const setCount = (id: string, raw: string) => {
    const n = parseInt(raw, 10);
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, pendingStock: Number.isFinite(n) && n >= 0 ? n : null }
          : item
      )
    );
  };

  const setUnlimited = (id: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, pendingStock: null } : item))
    );
  };

  const saveItem = async (id: string) => {
    const row = items.find((i) => i.id === id);
    if (!row || row.pendingStock === row.stock) return;
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, saving: true } : i)));
    try {
      const updated = await patchMenuItem(id, { stock: row.pendingStock });
      setItems((prev) =>
        prev.map((i) => (i.id === id ? { ...i, stock: updated.stock, saving: false } : i))
      );
    } catch {
      Alert.alert(t('alerts.errorTitle'), t('stock.saveFailed'));
      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, saving: false } : i)));
    }
  };

  // Group items by category name (item.category is the name string, not an id)
  const grouped = useMemo(() => {
    const map = new Map<string, StockRow[]>();
    for (const item of items) {
      const cat = item.category || 'Other';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(item);
    }
    const catOrder = new Map(categories.map((c, i) => [c.name, c.display_order ?? i]));
    return [...map.entries()].sort(
      ([a], [b]) => (catOrder.get(a) ?? 999) - (catOrder.get(b) ?? 999)
    );
  }, [items, categories]);

  const changed = useMemo(
    () => items.filter((i) => i.pendingStock !== i.stock && !i.saving),
    [items]
  );

  const saveAll = () => Promise.all(changed.map((i) => saveItem(i.id)));

  const renderItem = (item: StockRow) => {
    const isDirty = item.pendingStock !== item.stock;
    return (
      <View key={item.id} style={[styles.row, isDirty && styles.rowDirty]}>
        <Text style={styles.rowName} numberOfLines={1}>
          {item.name}
        </Text>
        <View style={styles.rowControls}>
          {countMode ? (
            <TextInput
              style={styles.countInput}
              value={item.pendingStock == null ? '' : String(item.pendingStock)}
              onChangeText={(v) => setCount(item.id, v)}
              onBlur={() => saveItem(item.id)}
              keyboardType="numeric"
              placeholder={t('stock.unlimited')}
              placeholderTextColor={PosColors.textMuted}
            />
          ) : (
            <>
              <Pressable
                accessibilityRole="button"
                disabled={item.pendingStock === null || item.pendingStock <= 0 || item.saving}
                onPress={() => adjust(item.id, -1)}
                style={[
                  styles.stepButton,
                  (item.pendingStock === null || item.saving) && styles.stepButtonDisabled,
                ]}>
                <MinusIcon
                  size={16}
                  color={item.pendingStock === null ? PosColors.textMuted : PosColors.text}
                />
              </Pressable>
              <Text
                style={[styles.stockValue, item.pendingStock === null && styles.stockUnlimited]}>
                {item.pendingStock == null ? '∞' : String(item.pendingStock)}
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={item.saving}
                onPress={() => adjust(item.id, 1)}
                style={[styles.stepButton, item.saving && styles.stepButtonDisabled]}>
                <PlusIcon size={16} color={PosColors.text} />
              </Pressable>
            </>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => setUnlimited(item.id)}
            style={[
              styles.unlimitedButton,
              item.pendingStock === null && styles.unlimitedButtonActive,
            ]}>
            <Text
              style={[
                styles.unlimitedButtonText,
                item.pendingStock === null && styles.unlimitedButtonTextActive,
              ]}>
              ∞
            </Text>
          </Pressable>
          {!countMode && isDirty && !item.saving && (
            <Pressable
              accessibilityRole="button"
              onPress={() => saveItem(item.id)}
              style={styles.saveRowButton}>
              <Text style={styles.saveRowButtonText}>{t('stock.save')}</Text>
            </Pressable>
          )}
          {item.saving && (
            <Text style={styles.savingText}>{t('stock.saving')}</Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('stock.back')}
          onPress={() => router.back()}
          style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{t('stock.title')}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setCountMode((v) => !v)}
          style={[styles.modeButton, countMode && styles.modeButtonActive]}>
          <Text style={[styles.modeButtonText, countMode && styles.modeButtonTextActive]}>
            {countMode ? t('stock.viewMode') : t('stock.countMode')}
          </Text>
        </Pressable>
        {changed.length > 0 && !countMode && (
          <Pressable accessibilityRole="button" onPress={saveAll} style={styles.saveAllButton}>
            <Text style={styles.saveAllButtonText}>
              {t('stock.saveAll', { count: changed.length })}
            </Text>
          </Pressable>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <Text style={styles.centerText}>{t('stock.loading')}</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.centerText}>{t('stock.loadError')}</Text>
          <Pressable accessibilityRole="button" onPress={load} style={styles.retryButton}>
            <Text style={styles.retryText}>{t('stock.retry')}</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.listContent}>
          {grouped.map(([catName, rows]) => (
            <View key={catName} style={styles.section}>
              <Text style={styles.sectionTitle}>{catName}</Text>
              {rows.map(renderItem)}
            </View>
          ))}
        </ScrollView>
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
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, color: PosColors.text, fontSize: 28, fontWeight: '800' },
  modeButton: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeButtonActive: { backgroundColor: PosColors.purple, borderColor: PosColors.purple },
  modeButtonText: { color: PosColors.textSecondary, fontSize: 14, fontWeight: '700' },
  modeButtonTextActive: { color: PosColors.text },
  saveAllButton: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: PosColors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveAllButtonText: { color: PosColors.background, fontSize: 14, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  centerText: { color: PosColors.textSecondary, fontSize: 18 },
  retryButton: {
    backgroundColor: PosColors.purple,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryText: { color: PosColors.text, fontSize: 16, fontWeight: '700' },
  listContent: { paddingHorizontal: 24, paddingBottom: 32, gap: 20 },
  section: { gap: 6 },
  sectionTitle: {
    color: PosColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
    paddingBottom: 4,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
  },
  rowDirty: { borderColor: PosColors.purple },
  rowName: { flex: 1, color: PosColors.text, fontSize: 16, fontWeight: '600' },
  rowControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepButtonDisabled: { opacity: 0.4 },
  stockValue: {
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '700',
    minWidth: 36,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  stockUnlimited: { color: PosColors.textMuted },
  countInput: {
    width: 72,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    paddingHorizontal: 10,
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  unlimitedButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlimitedButtonActive: { backgroundColor: PosColors.textMuted, borderColor: PosColors.textMuted },
  unlimitedButtonText: { color: PosColors.textMuted, fontSize: 18, fontWeight: '700' },
  unlimitedButtonTextActive: { color: PosColors.background },
  saveRowButton: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: PosColors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveRowButtonText: { color: PosColors.text, fontSize: 13, fontWeight: '800' },
  savingText: { color: PosColors.textMuted, fontSize: 13 },
});
