import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import { useMoney } from '@/data/settings';
import {
  BuffetPackage,
  createBuffetPackage,
  listBuffetPackages,
  startBuffetSession,
} from '@/data/buffet';

function BackIcon({ size = 20, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 5L8 12L15 19" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function PlusIcon({ size = 18, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 5V19M5 12H19" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

type CreateDraft = {
  name: string;
  pricePerHeadBaht: string;
  durationMinutes: string;
  drinksIncluded: boolean;
};

type SessionDraft = {
  packageId: string;
  billId: string;
  adults: number;
  children: number;
  seniors: number;
};

function Counter({
  label,
  value,
  min,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  onChange: (updater: (v: number) => number) => void;
}) {
  return (
    <View style={styles.counterRow}>
      <Text style={styles.counterLabel}>{label}</Text>
      <View style={styles.counterControls}>
        <Pressable
          accessibilityRole="button"
          onPress={() => onChange((v) => Math.max(min ?? 0, v - 1))}
          style={styles.counterBtn}>
          <Text style={styles.counterBtnText}>−</Text>
        </Pressable>
        <Text style={styles.counterValue}>{value}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => onChange((v) => v + 1)}
          style={styles.counterBtn}>
          <Text style={styles.counterBtnText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function BuffetManageScreen() {
  const { t } = useTranslation();
  const money = useMoney();
  const [packages, setPackages] = useState<BuffetPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [draft, setDraft] = useState<CreateDraft>({
    name: '',
    pricePerHeadBaht: '',
    durationMinutes: '120',
    drinksIncluded: false,
  });
  const [creating, setCreating] = useState(false);
  const [session, setSession] = useState<SessionDraft>({
    packageId: '',
    billId: '',
    adults: 1,
    children: 0,
    seniors: 0,
  });
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setPackages(await listBuffetPackages());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const canCreate =
    draft.name.trim().length > 0 &&
    parseFloat(draft.pricePerHeadBaht) > 0 &&
    !creating;

  const handleCreate = async () => {
    if (!canCreate) return;
    setCreating(true);
    try {
      await createBuffetPackage({
        name: draft.name.trim(),
        price_per_head: Math.round(parseFloat(draft.pricePerHeadBaht) * 100),
        duration_minutes: parseInt(draft.durationMinutes, 10) || 120,
        drinks_included: draft.drinksIncluded,
      });
      setDraft({ name: '', pricePerHeadBaht: '', durationMinutes: '120', drinksIncluded: false });
      setShowCreate(false);
      await load();
    } catch {
      Alert.alert(t('alerts.errorTitle'), t('buffetManage.createFailed'));
    } finally {
      setCreating(false);
    }
  };

  const handleStartSession = async () => {
    if (!session.packageId) {
      Alert.alert(t('alerts.errorTitle'), t('buffetManage.noPackageSelected'));
      return;
    }
    if (!session.billId.trim()) return;
    setStarting(true);
    try {
      await startBuffetSession({
        bill_id: session.billId.trim(),
        package_id: session.packageId,
        adults: session.adults,
        children: session.children || undefined,
        seniors: session.seniors || undefined,
      });
      Alert.alert(t('buffetManage.startSuccess'));
      setSession((s) => ({ ...s, billId: '' }));
    } catch {
      Alert.alert(t('alerts.errorTitle'), t('buffetManage.startFailed'));
    } finally {
      setStarting(false);
    }
  };

  const selectedPackage = packages.find((p) => p.id === session.packageId);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{t('buffetManage.title')}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowCreate(true)}
          style={styles.newButton}>
          <PlusIcon size={18} />
          <Text style={styles.newButtonText}>{t('buffetManage.newPackage')}</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        <View style={styles.listPane}>
          {loading ? (
            <Text style={styles.centerText}>{t('buffetManage.loading')}</Text>
          ) : error ? (
            <View style={styles.center}>
              <Text style={styles.centerText}>{t('buffetManage.loadError')}</Text>
              <Pressable accessibilityRole="button" onPress={load} style={styles.retryBtn}>
                <Text style={styles.retryText}>{t('buffetManage.retry')}</Text>
              </Pressable>
            </View>
          ) : packages.length === 0 ? (
            <Text style={styles.centerText}>{t('buffetManage.empty')}</Text>
          ) : (
            <FlatList
              data={packages}
              keyExtractor={(p) => p.id}
              contentContainerStyle={{ gap: 10, paddingBottom: 20 }}
              renderItem={({ item }) => {
                const isSelected = session.packageId === item.id;
                return (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setSession((s) => ({ ...s, packageId: item.id }))}
                    style={[styles.packageCard, isSelected && styles.packageCardSelected]}>
                    <View style={styles.packageCardTop}>
                      <Text style={styles.packageName}>{item.name}</Text>
                      <View style={[styles.statusPill, !item.active && styles.statusPillInactive]}>
                        <Text style={[styles.statusPillText, !item.active && styles.statusPillTextInactive]}>
                          {item.active ? t('buffetManage.active') : t('buffetManage.inactive')}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.packageMeta}>
                      <Text style={styles.metaText}>
                        {t('buffetManage.perHead', { price: money(item.price_per_head / 100) })}
                      </Text>
                      <Text style={styles.metaText}>
                        {t('buffetManage.duration', { minutes: item.duration_minutes })}
                      </Text>
                      {item.drinks_included && (
                        <Text style={[styles.metaText, { color: PosColors.green }]}>
                          {t('buffetManage.drinksIncluded')}
                        </Text>
                      )}
                    </View>
                  </Pressable>
                );
              }}
            />
          )}
        </View>

        <ScrollView style={styles.sessionPane} contentContainerStyle={styles.sessionContent}>
          <Text style={styles.sessionTitle}>{t('buffetManage.sessionTitle')}</Text>

          {selectedPackage ? (
            <View style={styles.selectedPill}>
              <Text style={styles.selectedPillText}>{selectedPackage.name}</Text>
            </View>
          ) : (
            <Text style={styles.selectHint}>{t('buffetManage.selectPackage')}</Text>
          )}

          <Text style={styles.fieldLabel}>{t('buffetManage.fieldBillId')}</Text>
          <TextInput
            style={styles.fieldInput}
            value={session.billId}
            onChangeText={(v) => setSession((s) => ({ ...s, billId: v }))}
            placeholder={t('buffetManage.billIdPlaceholder')}
            placeholderTextColor={PosColors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Counter
            label={t('buffetManage.fieldAdults')}
            value={session.adults}
            min={1}
            onChange={(updater) => setSession((s) => ({ ...s, adults: updater(s.adults) }))}
          />
          <Counter
            label={t('buffetManage.fieldChildren')}
            value={session.children}
            onChange={(updater) => setSession((s) => ({ ...s, children: updater(s.children) }))}
          />
          <Counter
            label={t('buffetManage.fieldSeniors')}
            value={session.seniors}
            onChange={(updater) => setSession((s) => ({ ...s, seniors: updater(s.seniors) }))}
          />

          <Pressable
            accessibilityRole="button"
            onPress={handleStartSession}
            disabled={starting || !session.packageId || !session.billId.trim()}
            style={[
              styles.startButton,
              (starting || !session.packageId || !session.billId.trim()) && styles.buttonDisabled,
            ]}>
            <Text style={styles.startButtonText}>
              {starting ? t('buffetManage.starting') : t('buffetManage.startSession')}
            </Text>
          </Pressable>
        </ScrollView>
      </View>

      <Modal
        visible={showCreate}
        transparent
        animationType="fade"
        onRequestClose={() => setShowCreate(false)}>
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{t('buffetManage.createTitle')}</Text>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              <Text style={styles.fieldLabel}>{t('buffetManage.fieldName')}</Text>
              <TextInput
                style={styles.fieldInput}
                value={draft.name}
                onChangeText={(v) => setDraft((d) => ({ ...d, name: v }))}
                placeholderTextColor={PosColors.textMuted}
              />
              <Text style={styles.fieldLabel}>{t('buffetManage.fieldPrice')}</Text>
              <TextInput
                style={styles.fieldInput}
                value={draft.pricePerHeadBaht}
                onChangeText={(v) => setDraft((d) => ({ ...d, pricePerHeadBaht: v }))}
                keyboardType="numeric"
                placeholderTextColor={PosColors.textMuted}
              />
              <Text style={styles.fieldLabel}>{t('buffetManage.fieldDuration')}</Text>
              <TextInput
                style={styles.fieldInput}
                value={draft.durationMinutes}
                onChangeText={(v) => setDraft((d) => ({ ...d, durationMinutes: v }))}
                keyboardType="numeric"
                placeholderTextColor={PosColors.textMuted}
              />
              <View style={styles.switchRow}>
                <Text style={styles.fieldLabel}>{t('buffetManage.fieldDrinks')}</Text>
                <Switch
                  value={draft.drinksIncluded}
                  onValueChange={(v) => setDraft((d) => ({ ...d, drinksIncluded: v }))}
                />
              </View>
            </ScrollView>
            <View style={styles.modalFooter}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowCreate(false)}
                style={[styles.modalBtn, styles.cancelModalBtn]}>
                <Text style={styles.cancelModalBtnText}>{t('buffetManage.cancel')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={handleCreate}
                disabled={!canCreate}
                style={[styles.modalBtn, styles.createModalBtn, !canCreate && styles.buttonDisabled]}>
                <Text style={styles.createModalBtnText}>
                  {creating ? t('buffetManage.creating') : t('buffetManage.create')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PosColors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 24, paddingTop: 20, paddingBottom: 16,
  },
  backButton: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  title: { flex: 1, color: PosColors.text, fontSize: 28, fontWeight: '800' },
  newButton: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    height: 44, paddingHorizontal: 16, borderRadius: 12,
    backgroundColor: PosColors.purple,
  },
  newButtonText: { color: PosColors.text, fontSize: 15, fontWeight: '700' },
  body: { flex: 1, flexDirection: 'row' },
  listPane: {
    flex: 1,
    borderRightWidth: 1, borderRightColor: PosColors.border,
    paddingHorizontal: 20, paddingTop: 8,
  },
  center: { alignItems: 'center', marginTop: 40, gap: 12 },
  centerText: { color: PosColors.textSecondary, fontSize: 16, textAlign: 'center', marginTop: 40 },
  retryBtn: {
    backgroundColor: PosColors.purple, borderRadius: 999,
    paddingHorizontal: 20, paddingVertical: 10,
  },
  retryText: { color: PosColors.text, fontSize: 14, fontWeight: '700' },
  packageCard: {
    backgroundColor: PosColors.surface, borderWidth: 1, borderColor: PosColors.border,
    borderRadius: 14, padding: 16, gap: 8,
  },
  packageCardSelected: { borderColor: PosColors.purple, backgroundColor: PosColors.surfaceElevated },
  packageCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  packageName: { flex: 1, color: PosColors.text, fontSize: 17, fontWeight: '700' },
  statusPill: {
    backgroundColor: PosColors.green + '33', borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 3,
  },
  statusPillInactive: { backgroundColor: PosColors.surfaceElevated },
  statusPillText: { color: PosColors.green, fontSize: 12, fontWeight: '700' },
  statusPillTextInactive: { color: PosColors.textMuted },
  packageMeta: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  metaText: { color: PosColors.textSecondary, fontSize: 14 },
  sessionPane: { width: 320 },
  sessionContent: { padding: 20, gap: 14 },
  sessionTitle: { color: PosColors.text, fontSize: 20, fontWeight: '800' },
  selectedPill: {
    backgroundColor: PosColors.purple + '22', borderRadius: 10,
    padding: 10, borderWidth: 1, borderColor: PosColors.purple + '55',
  },
  selectedPillText: { color: PosColors.purple, fontSize: 15, fontWeight: '700' },
  selectHint: { color: PosColors.textMuted, fontSize: 14, fontStyle: 'italic' },
  fieldLabel: { color: PosColors.textSecondary, fontSize: 13, fontWeight: '700' },
  fieldInput: {
    height: 44, borderRadius: 10, borderWidth: 1, borderColor: PosColors.border,
    backgroundColor: PosColors.surface, paddingHorizontal: 12,
    color: PosColors.text, fontSize: 15,
  },
  counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counterLabel: { color: PosColors.text, fontSize: 15, fontWeight: '600' },
  counterControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  counterBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: PosColors.surfaceElevated, borderWidth: 1, borderColor: PosColors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  counterBtnText: { color: PosColors.text, fontSize: 20, fontWeight: '700', lineHeight: 24 },
  counterValue: { color: PosColors.text, fontSize: 18, fontWeight: '700', minWidth: 24, textAlign: 'center' },
  startButton: {
    height: 52, borderRadius: 14, backgroundColor: PosColors.green,
    alignItems: 'center', justifyContent: 'center', marginTop: 4,
  },
  startButtonText: { color: PosColors.background, fontSize: 16, fontWeight: '800' },
  buttonDisabled: { opacity: 0.4 },
  overlay: {
    flex: 1, backgroundColor: 'rgba(6,8,16,0.75)',
    alignItems: 'center', justifyContent: 'center',
  },
  modalCard: {
    width: 400, maxHeight: 520,
    backgroundColor: PosColors.surface, borderWidth: 1, borderColor: PosColors.border,
    borderRadius: 20, padding: 24, gap: 16,
  },
  modalTitle: { color: PosColors.text, fontSize: 20, fontWeight: '800' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44 },
  modalFooter: { flexDirection: 'row', gap: 10 },
  modalBtn: { flex: 1, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cancelModalBtn: { borderWidth: 1, borderColor: PosColors.border, backgroundColor: PosColors.surfaceElevated },
  cancelModalBtnText: { color: PosColors.text, fontSize: 16, fontWeight: '800' },
  createModalBtn: { backgroundColor: PosColors.purple },
  createModalBtnText: { color: PosColors.text, fontSize: 16, fontWeight: '800' },
});
