import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import { createTable, deleteTable, listTables, RestaurantTable, updateTable } from '@/data/tables';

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

export default function TableManageScreen() {
  const { t } = useTranslation();

  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [zoneDrafts, setZoneDrafts] = useState<Record<string, string>>({});
  const [labelDrafts, setLabelDrafts] = useState<Record<string, string>>({});

  const [newZone, setNewZone] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await listTables();
      setTables(data);
      setZoneDrafts(Object.fromEntries(data.map((tb) => [tb.id, tb.zone])));
      setLabelDrafts(Object.fromEntries(data.map((tb) => [tb.id, tb.label])));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, reloadToken]);

  const handleCreate = async () => {
    const zone = newZone.trim();
    const label = newLabel.trim();
    if (!zone || !label) {
      Alert.alert(t('tableManage.createFailed'), t('tableManage.fieldsRequired'));
      return;
    }
    setCreating(true);
    try {
      await createTable({ zone, label });
      setNewZone('');
      setNewLabel('');
      setReloadToken((n) => n + 1);
    } catch (e) {
      Alert.alert(t('tableManage.createFailed'), e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  };

  const handleCommit = async (table: RestaurantTable) => {
    const nextZone = (zoneDrafts[table.id] ?? '').trim();
    const nextLabel = (labelDrafts[table.id] ?? '').trim();
    if (!nextZone || !nextLabel) {
      setZoneDrafts((c) => ({ ...c, [table.id]: table.zone }));
      setLabelDrafts((c) => ({ ...c, [table.id]: table.label }));
      return;
    }
    if (nextZone === table.zone && nextLabel === table.label) return;

    setTables((current) =>
      current.map((tb) => (tb.id === table.id ? { ...tb, zone: nextZone, label: nextLabel } : tb))
    );
    try {
      await updateTable(table.id, { zone: nextZone, label: nextLabel });
    } catch (e) {
      setTables((current) =>
        current.map((tb) => (tb.id === table.id ? { ...tb, zone: table.zone, label: table.label } : tb))
      );
      setZoneDrafts((c) => ({ ...c, [table.id]: table.zone }));
      setLabelDrafts((c) => ({ ...c, [table.id]: table.label }));
      Alert.alert(t('tableManage.updateFailed'), e instanceof Error ? e.message : String(e));
    }
  };

  const handleDelete = (table: RestaurantTable) => {
    Alert.alert(
      t('tableManage.deleteConfirmTitle'),
      t('tableManage.deleteConfirmBody', { label: table.label }),
      [
        { text: t('tableManage.cancel'), style: 'cancel' },
        {
          text: t('tableManage.delete'),
          style: 'destructive',
          onPress: async () => {
            const previous = tables;
            setTables((current) => current.filter((tb) => tb.id !== table.id));
            try {
              await deleteTable(table.id);
            } catch (e) {
              setTables(previous);
              Alert.alert(t('tableManage.deleteFailed'), e instanceof Error ? e.message : String(e));
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tableManage.back')}
          onPress={() => router.back()}
          style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{t('tableManage.title')}</Text>
      </View>

      <View style={styles.createRow}>
        <TextInput
          value={newZone}
          onChangeText={setNewZone}
          placeholder={t('tableManage.zonePlaceholder')}
          placeholderTextColor={PosColors.textMuted}
          style={styles.zoneInput}
        />
        <TextInput
          value={newLabel}
          onChangeText={setNewLabel}
          onSubmitEditing={handleCreate}
          placeholder={t('tableManage.labelPlaceholder')}
          placeholderTextColor={PosColors.textMuted}
          style={styles.labelInput}
        />
        <Pressable
          accessibilityRole="button"
          disabled={creating}
          onPress={handleCreate}
          style={[styles.addButton, creating && styles.addButtonDisabled]}>
          <Text style={styles.addButtonText}>{t('tableManage.add')}</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('tableManage.loading')}</Text>
        </View>
      ) : error ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('tableManage.loadError')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setReloadToken((n) => n + 1)}
            style={styles.retryButton}>
            <Text style={styles.retryButtonText}>{t('tableManage.retry')}</Text>
          </Pressable>
        </View>
      ) : tables.length === 0 ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('tableManage.empty')}</Text>
        </View>
      ) : (
        <FlatList
          data={tables}
          keyExtractor={(table) => table.id}
          contentContainerStyle={styles.list}
          renderItem={({ item: table }) => (
            <View style={styles.row}>
              <TextInput
                value={zoneDrafts[table.id] ?? table.zone}
                onChangeText={(text) => setZoneDrafts((c) => ({ ...c, [table.id]: text }))}
                onBlur={() => handleCommit(table)}
                onSubmitEditing={() => handleCommit(table)}
                style={styles.zoneInput}
              />
              <TextInput
                value={labelDrafts[table.id] ?? table.label}
                onChangeText={(text) => setLabelDrafts((c) => ({ ...c, [table.id]: text }))}
                onBlur={() => handleCommit(table)}
                onSubmitEditing={() => handleCommit(table)}
                style={styles.labelInput}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('tableManage.delete')}
                onPress={() => handleDelete(table)}
                style={styles.deleteButton}>
                <Text style={styles.deleteButtonText}>{t('tableManage.delete')}</Text>
              </Pressable>
            </View>
          )}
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
  createRow: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 16,
    padding: 12,
  },
  addButton: {
    height: 48,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: PosColors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonDisabled: {
    opacity: 0.5,
  },
  addButtonText: {
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  list: {
    gap: 10,
    paddingBottom: 24,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 16,
    padding: 12,
  },
  zoneInput: {
    width: 90,
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
  },
  labelInput: {
    flex: 1,
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
  },
  deleteButton: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 12,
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
