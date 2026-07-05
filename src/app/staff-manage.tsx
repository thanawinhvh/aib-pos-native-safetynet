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
  Text,
  TextInput,
  View,
} from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import { logout, StaffRole, useCurrentStaff } from '@/data/auth';
import {
  ASSIGNABLE_ROLES,
  createStaff,
  deactivateStaff,
  listStaff,
  StaffMember,
} from '@/data/staff';

type IconProps = { size?: number; color?: string };

function BackIcon({ size = 20, color = PosColors.text }: IconProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 5L8 12L15 19" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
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

function roleBadgeColor(role: StaffRole): string {
  switch (role) {
    case 'super_admin':
    case 'owner':
      return '#F59E0B';
    case 'manager':
      return PosColors.purple;
    case 'cashier':
      return PosColors.green;
    case 'kitchen':
      return '#F87171';
    default:
      return PosColors.textSecondary;
  }
}

type CreateDraft = {
  username: string;
  display_name: string;
  password: string;
  role: StaffRole;
};

const EMPTY_DRAFT: CreateDraft = {
  username: '',
  display_name: '',
  password: '',
  role: 'staff',
};

function CreateModal({
  visible,
  onClose,
  onCreate,
}: {
  visible: boolean;
  onClose: () => void;
  onCreate: (draft: CreateDraft) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<CreateDraft>(EMPTY_DRAFT);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof CreateDraft) => (value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const canCreate =
    draft.username.trim().length > 0 &&
    draft.display_name.trim().length > 0 &&
    draft.password.trim().length >= 4 &&
    !busy;

  const handleCreate = async () => {
    if (!canCreate) return;
    setBusy(true);
    try {
      await onCreate({ ...draft, username: draft.username.trim(), display_name: draft.display_name.trim() });
      setDraft(EMPTY_DRAFT);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>{t('staffManage.createTitle')}</Text>
          <ScrollView contentContainerStyle={styles.modalContent}>
            <Text style={styles.fieldLabel}>{t('staffManage.fieldUsername')}</Text>
            <TextInput
              style={styles.fieldInput}
              value={draft.username}
              onChangeText={set('username')}
              autoCapitalize="none"
              autoCorrect={false}
              placeholderTextColor={PosColors.textMuted}
            />
            <Text style={styles.fieldLabel}>{t('staffManage.fieldDisplayName')}</Text>
            <TextInput
              style={styles.fieldInput}
              value={draft.display_name}
              onChangeText={set('display_name')}
              placeholderTextColor={PosColors.textMuted}
            />
            <Text style={styles.fieldLabel}>{t('staffManage.fieldPassword')}</Text>
            <TextInput
              style={styles.fieldInput}
              value={draft.password}
              onChangeText={set('password')}
              secureTextEntry
              placeholderTextColor={PosColors.textMuted}
            />
            <Text style={styles.fieldLabel}>{t('staffManage.fieldRole')}</Text>
            <View style={styles.rolePicker}>
              {ASSIGNABLE_ROLES.map((role) => (
                <Pressable
                  key={role}
                  accessibilityRole="button"
                  onPress={() => setDraft((d) => ({ ...d, role }))}
                  style={[
                    styles.rolePill,
                    draft.role === role && { backgroundColor: roleBadgeColor(role) },
                  ]}>
                  <Text
                    style={[
                      styles.rolePillText,
                      draft.role === role && styles.rolePillTextActive,
                    ]}>
                    {t(`staffManage.role.${role}`, { defaultValue: role })}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
          <View style={styles.modalFooter}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={[styles.modalButton, styles.cancelButton]}>
              <Text style={styles.cancelButtonText}>{t('staffManage.cancel')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!canCreate}
              onPress={handleCreate}
              style={[styles.modalButton, styles.createButton, !canCreate && styles.buttonDisabled]}>
              <Text style={styles.createButtonText}>
                {busy ? t('staffManage.creating') : t('staffManage.create')}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function StaffManageScreen() {
  const { t } = useTranslation();
  const currentStaff = useCurrentStaff();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  // Redirect if not logged in
  useEffect(() => {
    if (!currentStaff) {
      router.replace('/staff-login');
    }
  }, [currentStaff]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      setStaff(await listStaff());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (currentStaff) load();
  }, [currentStaff, load]);

  const handleCreate = async (draft: CreateDraft) => {
    try {
      await createStaff(draft);
      await load();
    } catch {
      Alert.alert(t('alerts.errorTitle'), t('staffManage.createFailed'));
      throw new Error('create failed');
    }
  };

  const handleDeactivate = (member: StaffMember) => {
    Alert.alert(
      t('staffManage.deactivateTitle'),
      t('staffManage.deactivateMessage', { name: member.display_name }),
      [
        { text: t('staffManage.cancel'), style: 'cancel' },
        {
          text: t('staffManage.deactivate'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deactivateStaff(member.id);
              await load();
            } catch {
              Alert.alert(t('alerts.errorTitle'), t('staffManage.deactivateFailed'));
            }
          },
        },
      ]
    );
  };

  const handleLogout = () => {
    logout();
    router.back();
  };

  if (!currentStaff) return null;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>{t('staffManage.title')}</Text>
          <Text style={styles.subtitle}>{currentStaff.display_name}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowCreate(true)}
          style={styles.newButton}>
          <PlusIcon size={18} />
          <Text style={styles.newButtonText}>{t('staffManage.newStaff')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={handleLogout} style={styles.logoutButton}>
          <Text style={styles.logoutButtonText}>{t('staffManage.logout')}</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.center}>
          <Text style={styles.centerText}>{t('staffManage.loading')}</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.centerText}>{t('staffManage.loadError')}</Text>
          <Pressable accessibilityRole="button" onPress={load} style={styles.retryButton}>
            <Text style={styles.retryText}>{t('staffManage.retry')}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={staff}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={[styles.row, !item.active && styles.rowInactive]}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowName}>{item.display_name}</Text>
                <Text style={styles.rowUsername}>@{item.username}</Text>
              </View>
              <View style={[styles.roleBadge, { backgroundColor: roleBadgeColor(item.role) + '33' }]}>
                <Text style={[styles.roleBadgeText, { color: roleBadgeColor(item.role) }]}>
                  {t(`staffManage.role.${item.role}`, { defaultValue: item.role })}
                </Text>
              </View>
              {item.active && item.role !== 'owner' && item.role !== 'super_admin' && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => handleDeactivate(item)}
                  style={styles.deactivateButton}>
                  <Text style={styles.deactivateButtonText}>{t('staffManage.deactivate')}</Text>
                </Pressable>
              )}
              {!item.active && (
                <Text style={styles.inactiveLabel}>{t('staffManage.inactive')}</Text>
              )}
            </View>
          )}
        />
      )}

      <CreateModal
        visible={showCreate}
        onClose={() => setShowCreate(false)}
        onCreate={handleCreate}
      />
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
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 2 },
  title: { color: PosColors.text, fontSize: 28, fontWeight: '800' },
  subtitle: { color: PosColors.textSecondary, fontSize: 14 },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44, paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: PosColors.purple,
  },
  newButtonText: { color: PosColors.text, fontSize: 15, fontWeight: '700' },
  logoutButton: {
    height: 44, paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1, borderColor: PosColors.border,
    backgroundColor: PosColors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  logoutButtonText: { color: PosColors.text, fontSize: 14, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  centerText: { color: PosColors.textSecondary, fontSize: 18 },
  retryButton: {
    backgroundColor: PosColors.purple, borderRadius: 999,
    paddingHorizontal: 20, paddingVertical: 10,
  },
  retryText: { color: PosColors.text, fontSize: 16, fontWeight: '700' },
  list: { paddingHorizontal: 24, paddingBottom: 32, gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: PosColors.surface,
    borderWidth: 1, borderColor: PosColors.border,
    borderRadius: 14,
    paddingHorizontal: 18, paddingVertical: 14,
  },
  rowInactive: { opacity: 0.5 },
  rowInfo: { flex: 1, gap: 2 },
  rowName: { color: PosColors.text, fontSize: 17, fontWeight: '700' },
  rowUsername: { color: PosColors.textSecondary, fontSize: 13 },
  roleBadge: {
    paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 999,
  },
  roleBadgeText: { fontSize: 13, fontWeight: '700' },
  deactivateButton: {
    height: 36, paddingHorizontal: 14, borderRadius: 10,
    borderWidth: 1, borderColor: '#F87171',
    alignItems: 'center', justifyContent: 'center',
  },
  deactivateButtonText: { color: '#F87171', fontSize: 13, fontWeight: '700' },
  inactiveLabel: { color: PosColors.textMuted, fontSize: 13, fontWeight: '700' },
  // Modal
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(6,8,16,0.75)',
    alignItems: 'center', justifyContent: 'center',
  },
  modalCard: {
    width: 420, maxHeight: 560,
    backgroundColor: PosColors.surface,
    borderWidth: 1, borderColor: PosColors.border,
    borderRadius: 20, padding: 24, gap: 16,
  },
  modalTitle: { color: PosColors.text, fontSize: 20, fontWeight: '800' },
  modalContent: { gap: 10 },
  fieldLabel: { color: PosColors.textSecondary, fontSize: 13, fontWeight: '700' },
  fieldInput: {
    height: 48, borderRadius: 12,
    borderWidth: 1, borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    paddingHorizontal: 14,
    color: PosColors.text, fontSize: 16,
  },
  rolePicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rolePill: {
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1, borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
  },
  rolePillText: { color: PosColors.textSecondary, fontSize: 14, fontWeight: '700' },
  rolePillTextActive: { color: PosColors.background },
  modalFooter: { flexDirection: 'row', gap: 10 },
  modalButton: {
    flex: 1, height: 52, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
  },
  cancelButton: {
    borderWidth: 1, borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
  },
  cancelButtonText: { color: PosColors.text, fontSize: 16, fontWeight: '800' },
  createButton: { backgroundColor: PosColors.purple },
  createButtonText: { color: PosColors.text, fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
  buttonDisabled: { opacity: 0.4 },
});
