import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { PosColors } from '@/constants/theme';
import { createMember, listMembers, Member } from '@/data/members';

type MemberLookupModalProps = {
  visible: boolean;
  onClose: () => void;
  onSelect: (member: Member) => void;
};

// Search-as-you-type by phone or name; if the query looks like a phone
// number with no exact match, offers to create + attach a new member
// inline, without leaving the order screen.
export function MemberLookupModal({ visible, onClose, onSelect }: MemberLookupModalProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Member[]>([]);
  const [loading, setLoading] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setQuery('');
      setResults([]);
      setNewName('');
      setCreateError(null);
    }
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      listMembers(query)
        .then((data) => {
          if (!cancelled) setResults(data);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, query]);

  const trimmedQuery = query.trim();
  const looksLikePhone = /^\d{6,}$/.test(trimmedQuery);
  const exactMatch = results.some((m) => m.phone === trimmedQuery);

  const handleCreate = async () => {
    const phone = trimmedQuery;
    const name = newName.trim();
    if (!phone || !name) return;
    setCreating(true);
    setCreateError(null);
    try {
      const member = await createMember({ phone, name });
      onSelect(member);
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('memberLookup.title')}</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('memberLookup.searchPlaceholder')}
            placeholderTextColor={PosColors.textSecondary}
            keyboardType="phone-pad"
            autoFocus
            style={styles.input}
          />

          <ScrollView style={styles.resultsList}>
            {loading ? (
              <ActivityIndicator color={PosColors.purple} style={styles.spinner} />
            ) : results.length > 0 ? (
              results.map((m) => (
                <Pressable
                  key={m.id}
                  accessibilityRole="button"
                  onPress={() => onSelect(m)}
                  style={styles.resultRow}>
                  <View style={styles.resultInfo}>
                    <Text style={styles.resultName}>{m.name}</Text>
                    <Text style={styles.resultPhone}>{m.phone}</Text>
                  </View>
                  <Text style={styles.resultPoints}>
                    {t('memberManage.pointsCount', { count: m.points_balance })}
                  </Text>
                </Pressable>
              ))
            ) : trimmedQuery ? (
              <Text style={styles.emptyText}>{t('memberLookup.noResults')}</Text>
            ) : null}
          </ScrollView>

          {!loading && looksLikePhone && !exactMatch && (
            <View style={styles.createBox}>
              <Text style={styles.createLabel}>{t('memberLookup.newMemberPrompt')}</Text>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder={t('memberManage.namePlaceholder')}
                placeholderTextColor={PosColors.textSecondary}
                style={styles.input}
              />
              {createError && <Text style={styles.errorText}>{createError}</Text>}
              <Pressable
                accessibilityRole="button"
                disabled={!newName.trim() || creating}
                onPress={handleCreate}
                style={[
                  styles.createButton,
                  (!newName.trim() || creating) && styles.buttonDisabled,
                ]}>
                <Text style={styles.createButtonText}>
                  {creating ? t('memberManage.loading') : t('memberLookup.createAndAttach')}
                </Text>
              </Pressable>
            </View>
          )}

          <Pressable accessibilityRole="button" onPress={onClose} style={styles.cancelButton}>
            <Text style={styles.cancelButtonText}>{t('shift.cancel')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(6,8,16,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: 380,
    maxHeight: 520,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 20,
    padding: 24,
    gap: 12,
  },
  title: {
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  input: {
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 44,
    color: PosColors.text,
    fontSize: 14,
  },
  resultsList: {
    maxHeight: 220,
  },
  spinner: {
    paddingVertical: 16,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: PosColors.border,
  },
  resultInfo: {
    gap: 2,
  },
  resultName: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  resultPhone: {
    color: PosColors.textSecondary,
    fontSize: 13,
  },
  resultPoints: {
    color: PosColors.chefPickText,
    fontSize: 13,
    fontWeight: '700',
  },
  emptyText: {
    color: PosColors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    paddingVertical: 16,
  },
  createBox: {
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: PosColors.border,
  },
  createLabel: {
    color: PosColors.textSecondary,
    fontSize: 13,
  },
  createButton: {
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createButtonText: {
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  errorText: {
    color: '#e05252',
    fontSize: 13,
  },
  cancelButton: {
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButtonText: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '800',
  },
});
