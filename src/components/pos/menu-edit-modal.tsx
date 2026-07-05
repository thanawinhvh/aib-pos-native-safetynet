import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PosColors } from '@/constants/theme';
import { MenuItem } from '@/data/menu';

type MenuEditModalProps = {
  item: MenuItem | null;
  onClose: () => void;
  onSave: (itemId: string, changes: { name: string; name_th: string; price: number }) => Promise<void>;
};

export function MenuEditModal({ item, onClose, onSave }: MenuEditModalProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [nameTh, setNameTh] = useState('');
  const [price, setPrice] = useState('');
  const [saving, setSaving] = useState(false);

  // Reset the draft fields whenever a new item is opened for editing.
  useEffect(() => {
    if (!item) return;
    setName(item.name);
    setNameTh(item.name_th);
    setPrice(String(item.price));
  }, [item]);

  if (!item) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(item.id, {
        name: name.trim(),
        name_th: nameTh.trim(),
        price: parseFloat(price) || 0,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('menuManage.editTitle')}</Text>

          <Text style={styles.label}>{t('menuManage.fieldName')}</Text>
          <TextInput value={name} onChangeText={setName} style={styles.input} />

          <Text style={styles.label}>{t('menuManage.fieldNameTh')}</Text>
          <TextInput value={nameTh} onChangeText={setNameTh} style={styles.input} />

          <Text style={styles.label}>{t('menuManage.fieldPrice')}</Text>
          <TextInput
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
            style={styles.input}
          />

          <View style={styles.buttonRow}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              disabled={saving}
              style={[styles.button, styles.cancelButton]}>
              <Text style={styles.cancelButtonText}>{t('menuManage.cancel')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={handleSave}
              disabled={saving}
              style={[styles.button, styles.saveButton]}>
              <Text style={styles.saveButtonText}>
                {saving ? t('menuManage.saving') : t('menuManage.save')}
              </Text>
            </Pressable>
          </View>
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
    width: 400,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 20,
    padding: 24,
    gap: 10,
  },
  title: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 4,
  },
  label: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    paddingHorizontal: 14,
    color: PosColors.text,
    fontSize: 17,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  button: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
  },
  cancelButtonText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  saveButton: {
    backgroundColor: PosColors.purple,
  },
  saveButtonText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
