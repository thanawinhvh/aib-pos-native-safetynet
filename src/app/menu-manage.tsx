import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { resolveApiUrl } from '@/api/client';
import { PencilIcon } from '@/components/pos/icons';
import { MenuEditModal } from '@/components/pos/menu-edit-modal';
import { PosColors } from '@/constants/theme';
import {
  createMenuItem,
  deleteMenuItem,
  fetchCategories,
  fetchMenu,
  MenuCategory,
  MenuItem,
  MenuItemInput,
  patchMenuItem,
} from '@/data/menu';
import { useMoney } from '@/data/settings';
import { SupportedLanguage } from '@/i18n';

const ALL_CATEGORY_ID = 'all';

function BackIcon({ size = 22, color = PosColors.text }: { size?: number; color?: string }) {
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

export default function MenuManageScreen() {
  const { t, i18n } = useTranslation();
  const currentLanguage = i18n.language as SupportedLanguage;
  const money = useMoney();

  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [activeCategory, setActiveCategory] = useState<string>(ALL_CATEGORY_ID);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [creatingItem, setCreatingItem] = useState(false);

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

  const itemName = useCallback(
    (item: MenuItem) => (currentLanguage === 'th' ? item.name_th || item.name : item.name),
    [currentLanguage]
  );

  const filteredItems = useMemo(() => {
    if (activeCategory === ALL_CATEGORY_ID) return menu;
    // ponytail: item.category on /api/menu is the category *name*, not the
    // /api/menu/categories id — resolve id → name before filtering (same
    // gotcha as the main POS screen).
    const activeCategoryName = categories.find((c) => c.id === activeCategory)?.name;
    return menu.filter((item) => item.category === activeCategoryName);
  }, [menu, categories, activeCategory]);

  const handleToggleAvailable = async (item: MenuItem, nextAvailable: boolean) => {
    setMenu((current) =>
      current.map((m) => (m.id === item.id ? { ...m, available: nextAvailable } : m))
    );
    try {
      await patchMenuItem(item.id, { available: nextAvailable });
    } catch (e) {
      // revert on failure
      setMenu((current) =>
        current.map((m) => (m.id === item.id ? { ...m, available: item.available } : m))
      );
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    }
  };

  const handleSaveEdit = async (itemId: string | null, changes: MenuItemInput) => {
    try {
      if (itemId == null) {
        await createMenuItem(changes);
      } else {
        await patchMenuItem(itemId, changes);
      }
      setEditingItem(null);
      setCreatingItem(false);
      setReloadToken((n) => n + 1);
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    try {
      await deleteMenuItem(itemId);
      setMenu((current) => current.filter((m) => m.id !== itemId));
      setEditingItem(null);
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    }
  };

  const confirmDeleteItem = (item: MenuItem) => {
    Alert.alert(t('menuManage.deleteConfirmTitle'), t('menuManage.deleteConfirmMessage', { name: item.name }), [
      { text: t('menuManage.cancel'), style: 'cancel' },
      { text: t('menuManage.delete'), style: 'destructive', onPress: () => handleDeleteItem(item.id) },
    ]);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('menuManage.back')}
          onPress={() => router.back()}
          style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{t('menuManage.title')}</Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => setCreatingItem(true)}
          style={styles.newItemButton}>
          <Text style={styles.newItemButtonText}>{t('menuManage.newItem')}</Text>
        </Pressable>
      </View>

      <View style={styles.categoryRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setActiveCategory(ALL_CATEGORY_ID)}
          style={[styles.categoryChip, activeCategory === ALL_CATEGORY_ID && styles.categoryChipActive]}>
          <Text
            style={[
              styles.categoryChipText,
              activeCategory === ALL_CATEGORY_ID && styles.categoryChipTextActive,
            ]}>
            {t('menuManage.allCategories')}
          </Text>
        </Pressable>
        {categories.map((category) => {
          const active = category.id === activeCategory;
          return (
            <Pressable
              key={category.id}
              accessibilityRole="button"
              onPress={() => setActiveCategory(category.id)}
              style={[styles.categoryChip, active && styles.categoryChipActive]}>
              <Text style={[styles.categoryChipText, active && styles.categoryChipTextActive]}>
                {category.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('menuManage.loading')}</Text>
        </View>
      ) : error ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('menuManage.loadError')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setReloadToken((n) => n + 1)}
            style={styles.retryButton}>
            <Text style={styles.retryButtonText}>{t('menuManage.retry')}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.row}>
              {item.image_url ? (
                <Image
                  source={{ uri: resolveApiUrl(item.image_url) }}
                  style={styles.thumb}
                  contentFit="cover"
                />
              ) : (
                <View style={[styles.thumb, styles.thumbFallback]} />
              )}

              <Text style={styles.itemName} numberOfLines={1}>
                {itemName(item)}
              </Text>

              <Text style={styles.itemPrice}>{money(item.price)}</Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('accessibility.editPrice', { name: itemName(item) })}
                onPress={() => setEditingItem(item)}
                style={styles.editButton}>
                <PencilIcon size={16} color={PosColors.text} />
              </Pressable>

              <Switch
                value={item.available}
                onValueChange={(next) => handleToggleAvailable(item, next)}
                trackColor={{ false: PosColors.border, true: PosColors.green }}
                thumbColor={PosColors.text}
              />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('menuManage.delete')}
                onPress={() => confirmDeleteItem(item)}
                style={styles.deleteRowButton}>
                <Text style={styles.deleteRowButtonText}>×</Text>
              </Pressable>
            </View>
          )}
        />
      )}

      <MenuEditModal
        item={editingItem}
        categories={categories}
        onClose={() => setEditingItem(null)}
        onSave={handleSaveEdit}
        onDelete={handleDeleteItem}
      />
      {creatingItem && (
        <MenuEditModal
          item={null}
          isNew
          categories={categories}
          onClose={() => setCreatingItem(false)}
          onSave={handleSaveEdit}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PosColors.background,
    padding: 24,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: PosColors.text,
    fontSize: 24,
    fontWeight: '800',
    flex: 1,
  },
  newItemButton: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: PosColors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newItemButtonText: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '800',
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  categoryChip: {
    height: 44,
    borderRadius: 22,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryChipActive: {
    backgroundColor: PosColors.surfaceElevated,
    borderColor: PosColors.purple,
  },
  categoryChipText: {
    color: PosColors.textSecondary,
    fontSize: 16,
    fontWeight: '700',
  },
  categoryChipTextActive: {
    color: PosColors.text,
  },
  list: {
    gap: 10,
    paddingBottom: 24,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 16,
    padding: 12,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 12,
  },
  thumbFallback: {
    backgroundColor: PosColors.surfaceElevated,
  },
  itemName: {
    flex: 1,
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '700',
  },
  itemPrice: {
    color: PosColors.green,
    fontSize: 18,
    fontWeight: '700',
    minWidth: 90,
    textAlign: 'right',
  },
  editButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteRowButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteRowButtonText: {
    color: '#EF4444',
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 22,
  },
  centerMessage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  messageText: {
    color: PosColors.textSecondary,
    fontSize: 18,
  },
  retryButton: {
    height: 48,
    paddingHorizontal: 24,
    borderRadius: 14,
    backgroundColor: PosColors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
});
