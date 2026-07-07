import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import {
  CategoryRoute,
  deleteCategory,
  fetchCategories,
  MenuCategory,
  renameCategory,
  setCategoryRoute,
} from '@/data/menu';

const ROUTES: CategoryRoute[] = ['kitchen', 'bar', 'both'];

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

function InfoIcon({ size = 18, color = PosColors.textSecondary }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 21C16.9706 21 21 16.9706 21 12C21 7.02944 16.9706 3 12 3C7.02944 3 3 7.02944 3 12C3 16.9706 7.02944 21 12 21Z"
        stroke={color}
        strokeWidth={1.6}
      />
      <Path d="M12 11V16.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M12 7.75V7.76" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}

export default function CategoryManageScreen() {
  const { t } = useTranslation();

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchCategories();
      setCategories(data);
      setNameDrafts(Object.fromEntries(data.map((c) => [c.id, c.name])));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, reloadToken]);

  const handleCommitName = async (category: MenuCategory) => {
    const nextName = (nameDrafts[category.id] ?? '').trim();
    if (!nextName || nextName === category.name) {
      setNameDrafts((current) => ({ ...current, [category.id]: category.name }));
      return;
    }
    setCategories((current) =>
      current.map((c) => (c.id === category.id ? { ...c, name: nextName } : c))
    );
    try {
      await renameCategory(category.id, nextName);
    } catch (e) {
      setCategories((current) =>
        current.map((c) => (c.id === category.id ? { ...c, name: category.name } : c))
      );
      setNameDrafts((current) => ({ ...current, [category.id]: category.name }));
      Alert.alert(t('categoryManage.renameFailed'), e instanceof Error ? e.message : String(e));
    }
  };

  const handleSetRoute = async (category: MenuCategory, nextRoute: CategoryRoute) => {
    if (nextRoute === category.route) return;
    const previousRoute = category.route;
    setBusyId(category.id);
    setCategories((current) =>
      current.map((c) => (c.id === category.id ? { ...c, route: nextRoute } : c))
    );
    try {
      await setCategoryRoute(category.id, nextRoute);
    } catch (e) {
      setCategories((current) =>
        current.map((c) => (c.id === category.id ? { ...c, route: previousRoute } : c))
      );
      Alert.alert(t('categoryManage.routeFailed'), e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = (category: MenuCategory) => {
    const doDelete = async () => {
      const previous = categories;
      setCategories((current) => current.filter((c) => c.id !== category.id));
      try {
        await deleteCategory(category.id);
      } catch (e) {
        setCategories(previous);
        // The 409 "still has N items" message comes straight from the
        // backend and is the actually useful text here — surface it
        // verbatim rather than a generic failure message.
        const message = e instanceof Error ? e.message : String(e);
        if (Platform.OS === 'web') {
          window.alert(`${t('categoryManage.deleteFailed')}\n${message}`);
        } else {
          Alert.alert(t('categoryManage.deleteFailed'), message);
        }
      }
    };

    // RN Web's Alert.alert is a silent no-op — on web the Delete button
    // looked completely dead because the confirm dialog never appeared.
    // Use the browser's own confirm there; native keeps the RN dialog.
    if (Platform.OS === 'web') {
      const ok = window.confirm(
        `${t('categoryManage.deleteConfirmTitle')}\n${t('categoryManage.deleteConfirmBody', { name: category.name })}`
      );
      if (ok) doDelete();
      return;
    }
    Alert.alert(
      t('categoryManage.deleteConfirmTitle'),
      t('categoryManage.deleteConfirmBody', { name: category.name }),
      [
        { text: t('categoryManage.cancel'), style: 'cancel' },
        { text: t('categoryManage.delete'), style: 'destructive', onPress: doDelete },
      ]
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('categoryManage.back')}
          onPress={() => router.back()}
          style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{t('categoryManage.title')}</Text>
      </View>

      <View style={styles.note}>
        <InfoIcon />
        <Text style={styles.noteText}>{t('categoryManage.routeNote')}</Text>
      </View>

      {loading ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('categoryManage.loading')}</Text>
        </View>
      ) : error ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('categoryManage.loadError')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setReloadToken((n) => n + 1)}
            style={styles.retryButton}>
            <Text style={styles.retryButtonText}>{t('categoryManage.retry')}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={categories}
          keyExtractor={(category) => category.id}
          contentContainerStyle={styles.list}
          renderItem={({ item: category }) => {
            const rowBusy = busyId === category.id;
            return (
              <View style={styles.row}>
                <TextInput
                  value={nameDrafts[category.id] ?? category.name}
                  onChangeText={(text) =>
                    setNameDrafts((current) => ({ ...current, [category.id]: text }))
                  }
                  onBlur={() => handleCommitName(category)}
                  onSubmitEditing={() => handleCommitName(category)}
                  style={styles.nameInput}
                />

                <Text style={styles.itemCount}>
                  {t('categoryManage.itemCount', { count: category.item_count })}
                </Text>

                <View style={styles.routeGroup}>
                  <Text style={styles.routeLabel}>{t('categoryManage.routeLabel')}</Text>
                  <View style={styles.routeButtons}>
                    {ROUTES.map((routeOption) => {
                      const active = routeOption === category.route;
                      return (
                        <Pressable
                          key={routeOption}
                          accessibilityRole="button"
                          disabled={rowBusy}
                          onPress={() => handleSetRoute(category, routeOption)}
                          style={[
                            styles.routeButton,
                            active && styles.routeButtonActive,
                            rowBusy && styles.routeButtonDisabled,
                          ]}>
                          <Text style={[styles.routeButtonText, active && styles.routeButtonTextActive]}>
                            {t(`categoryManage.route.${routeOption}`)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('categoryManage.delete')}
                  disabled={rowBusy}
                  onPress={() => handleDelete(category)}
                  style={[styles.deleteButton, rowBusy && styles.routeButtonDisabled]}>
                  <Text style={styles.deleteButtonText}>{t('categoryManage.delete')}</Text>
                </Pressable>
              </View>
            );
          }}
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
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 14,
    padding: 14,
  },
  noteText: {
    flex: 1,
    color: PosColors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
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
    padding: 16,
  },
  nameInput: {
    flex: 1,
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '700',
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
  },
  itemCount: {
    color: PosColors.textSecondary,
    fontSize: 14,
    minWidth: 70,
    textAlign: 'right',
  },
  routeGroup: {
    gap: 6,
  },
  routeLabel: {
    color: PosColors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  routeButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  routeButton: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeButtonActive: {
    backgroundColor: PosColors.purple,
    borderColor: PosColors.purple,
  },
  routeButtonDisabled: {
    opacity: 0.5,
  },
  routeButtonText: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
  routeButtonTextActive: {
    color: PosColors.text,
  },
  deleteButton: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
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
