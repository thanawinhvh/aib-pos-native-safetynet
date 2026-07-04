import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PosColors } from '@/constants/theme';
import { useMoney } from '@/data/settings';
import { Shift } from '@/data/shift';

type CloseShiftModalProps = {
  visible: boolean;
  shift: Shift | null;
  onClose: () => void;
  onConfirm: (closedBy: string, countedCashBaht: number, notes: string) => void;
  busy?: boolean;
};

export function CloseShiftModal({ visible, shift, onClose, onConfirm, busy = false }: CloseShiftModalProps) {
  const { t } = useTranslation();
  const money = useMoney();
  const [closedBy, setClosedBy] = useState('');
  const [countedCash, setCountedCash] = useState('');
  const [notes, setNotes] = useState('');

  const canConfirm = closedBy.trim().length > 0 && countedCash.trim().length > 0 && !busy;

  const handleConfirm = () => {
    if (!canConfirm) return;
    onConfirm(closedBy.trim(), parseFloat(countedCash) || 0, notes.trim());
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('shift.closeTitle')}</Text>

          {shift ? (
            <View style={styles.summary}>
              <Text style={styles.summaryLine}>
                {t('shift.openedBy', { name: shift.opened_by })}
              </Text>
              <Text style={styles.summaryLine}>
                {t('shift.openingCashLine', { amount: money(shift.opening_cash / 100) })}
              </Text>
            </View>
          ) : null}

          <TextInput
            value={closedBy}
            onChangeText={setClosedBy}
            placeholder={t('shift.staffName')}
            placeholderTextColor={PosColors.textSecondary}
            style={styles.input}
          />
          <TextInput
            value={countedCash}
            onChangeText={setCountedCash}
            placeholder={t('shift.countedCash')}
            placeholderTextColor={PosColors.textSecondary}
            keyboardType="numeric"
            style={styles.input}
          />
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder={t('shift.notesOptional')}
            placeholderTextColor={PosColors.textSecondary}
            style={styles.input}
          />

          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={onClose} style={[styles.button, styles.cancelButton]}>
              <Text style={styles.cancelButtonText}>{t('shift.cancel')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!canConfirm}
              onPress={handleConfirm}
              style={[styles.button, styles.confirmButton, !canConfirm && styles.buttonDisabled]}>
              <Text style={styles.confirmButtonText}>
                {busy ? t('shift.closing') : t('shift.closeButton')}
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
    width: 340,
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
    marginBottom: 4,
  },
  summary: {
    backgroundColor: PosColors.surfaceElevated,
    borderRadius: 12,
    padding: 12,
    gap: 4,
    marginBottom: 4,
  },
  summaryLine: {
    color: PosColors.textSecondary,
    fontSize: 13,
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
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  button: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    backgroundColor: PosColors.surfaceElevated,
  },
  cancelButtonText: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  confirmButton: {
    backgroundColor: PosColors.green,
  },
  confirmButtonText: {
    color: PosColors.background,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
});
