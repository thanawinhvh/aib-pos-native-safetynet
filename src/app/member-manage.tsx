import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import { createMember, listMembers, Member, updateMember } from '@/data/members';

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

export default function MemberManageScreen() {
  const { t } = useTranslation();

  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [search, setSearch] = useState('');
  const [phoneDrafts, setPhoneDrafts] = useState<Record<string, string>>({});
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});

  const [newPhone, setNewPhone] = useState('');
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async (query: string) => {
    setLoading(true);
    setError(false);
    try {
      const data = await listMembers(query);
      setMembers(data);
      setPhoneDrafts(Object.fromEntries(data.map((m) => [m.id, m.phone])));
      setNameDrafts(Object.fromEntries(data.map((m) => [m.id, m.name])));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(search);
  }, [load, reloadToken, search]);

  const handleCreate = async () => {
    const phone = newPhone.trim();
    const name = newName.trim();
    if (!phone || !name) {
      Alert.alert(t('memberManage.createFailed'), t('memberManage.fieldsRequired'));
      return;
    }
    setCreating(true);
    try {
      await createMember({ phone, name });
      setNewPhone('');
      setNewName('');
      setReloadToken((n) => n + 1);
    } catch (e) {
      Alert.alert(t('memberManage.createFailed'), e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  };

  const handleCommit = async (member: Member) => {
    const nextPhone = (phoneDrafts[member.id] ?? '').trim();
    const nextName = (nameDrafts[member.id] ?? '').trim();
    if (!nextPhone || !nextName) {
      setPhoneDrafts((c) => ({ ...c, [member.id]: member.phone }));
      setNameDrafts((c) => ({ ...c, [member.id]: member.name }));
      return;
    }
    if (nextPhone === member.phone && nextName === member.name) return;

    setMembers((current) =>
      current.map((m) => (m.id === member.id ? { ...m, phone: nextPhone, name: nextName } : m))
    );
    try {
      await updateMember(member.id, { phone: nextPhone, name: nextName });
    } catch (e) {
      setMembers((current) =>
        current.map((m) => (m.id === member.id ? { ...m, phone: member.phone, name: member.name } : m))
      );
      setPhoneDrafts((c) => ({ ...c, [member.id]: member.phone }));
      setNameDrafts((c) => ({ ...c, [member.id]: member.name }));
      Alert.alert(t('memberManage.updateFailed'), e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('memberManage.back')}
          onPress={() => router.back()}
          style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <Text style={styles.title}>{t('memberManage.title')}</Text>
      </View>

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder={t('memberManage.searchPlaceholder')}
        placeholderTextColor={PosColors.textMuted}
        style={styles.searchInput}
      />

      <View style={styles.createRow}>
        <TextInput
          value={newPhone}
          onChangeText={setNewPhone}
          placeholder={t('memberManage.phonePlaceholder')}
          placeholderTextColor={PosColors.textMuted}
          keyboardType="phone-pad"
          style={styles.phoneInput}
        />
        <TextInput
          value={newName}
          onChangeText={setNewName}
          onSubmitEditing={handleCreate}
          placeholder={t('memberManage.namePlaceholder')}
          placeholderTextColor={PosColors.textMuted}
          style={styles.nameInput}
        />
        <Pressable
          accessibilityRole="button"
          disabled={creating}
          onPress={handleCreate}
          style={[styles.addButton, creating && styles.addButtonDisabled]}>
          <Text style={styles.addButtonText}>{t('memberManage.add')}</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('memberManage.loading')}</Text>
        </View>
      ) : error ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('memberManage.loadError')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setReloadToken((n) => n + 1)}
            style={styles.retryButton}>
            <Text style={styles.retryButtonText}>{t('memberManage.retry')}</Text>
          </Pressable>
        </View>
      ) : members.length === 0 ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('memberManage.empty')}</Text>
        </View>
      ) : (
        <FlatList
          data={members}
          keyExtractor={(member) => member.id}
          contentContainerStyle={styles.list}
          renderItem={({ item: member }) => (
            <View style={styles.row}>
              <TextInput
                value={phoneDrafts[member.id] ?? member.phone}
                onChangeText={(text) => setPhoneDrafts((c) => ({ ...c, [member.id]: text }))}
                onBlur={() => handleCommit(member)}
                onSubmitEditing={() => handleCommit(member)}
                keyboardType="phone-pad"
                style={styles.phoneInput}
              />
              <TextInput
                value={nameDrafts[member.id] ?? member.name}
                onChangeText={(text) => setNameDrafts((c) => ({ ...c, [member.id]: text }))}
                onBlur={() => handleCommit(member)}
                onSubmitEditing={() => handleCommit(member)}
                style={styles.nameInput}
              />
              <View style={styles.pointsBadge}>
                <Text style={styles.pointsBadgeText}>
                  {t('memberManage.pointsCount', { count: member.points_balance })}
                </Text>
              </View>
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
  searchInput: {
    color: PosColors.text,
    fontSize: 16,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 48,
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
  phoneInput: {
    width: 140,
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
  nameInput: {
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
  pointsBadge: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: PosColors.chefPickBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pointsBadgeText: {
    color: PosColors.chefPickText,
    fontSize: 14,
    fontWeight: '800',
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
