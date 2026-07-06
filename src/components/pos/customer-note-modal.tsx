import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PosColors } from '@/constants/theme';
import { CustomerSessionNote } from '@/data/customer-session';

type CustomerNoteModalProps = {
  visible: boolean;
  note: CustomerSessionNote | undefined;
  onClose: () => void;
  onDecline: () => void;
  onSave: (fields: { name: string; allergies: string; preferences: string }) => void;
  busy?: boolean;
};

// Walk-in / session-only tier: a plain staff-entered note tied to the
// current bill, gated behind explicit per-visit consent, wiped automatically
// when the bill closes (see clearCustomerSessionNote's call sites). This is
// NOT biometric/voice data and NOT the persistent LINE-linked "regular
// customer" tier — see src/data/customer-session.ts for the full design note.
export function CustomerNoteModal({ visible, note, onClose, onDecline, onSave, busy = false }: CustomerNoteModalProps) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(true);
  const [name, setName] = useState('');
  const [allergies, setAllergies] = useState('');
  const [preferences, setPreferences] = useState('');

  // Re-derive local state whenever the modal (re)opens, rather than carrying
  // stale drafts from a previously-viewed bill. A prior decline re-opens on
  // the ask screen (in case the customer changed their mind); an existing
  // consented note goes straight to the editable form.
  useEffect(() => {
    if (!visible) return;
    setAsking(note?.consented !== true);
    setName(note?.name ?? '');
    setAllergies(note?.allergies ?? '');
    setPreferences(note?.preferences ?? '');
  }, [visible, note]);

  const handleSave = () => {
    onSave({ name: name.trim(), allergies: allergies.trim(), preferences: preferences.trim() });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {asking ? (
            <>
              <Text style={styles.title}>{t('customerNote.askTitle')}</Text>
              <Text style={styles.body}>{t('customerNote.askBody')}</Text>
              {note?.consented === false && (
                <Text style={styles.declinedNotice}>{t('customerNote.declinedNotice')}</Text>
              )}

              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={onDecline}
                  style={[styles.button, styles.declineButton]}>
                  <Text style={styles.declineButtonText}>{t('customerNote.decline')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setAsking(false)}
                  style={[styles.button, styles.confirmButton]}>
                  <Text style={styles.confirmButtonText}>{t('customerNote.consent')}</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.title}>{t('customerNote.buttonLabel')}</Text>

              <Text style={styles.fieldLabel}>{t('customerNote.name')}</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={t('customerNote.namePlaceholder')}
                placeholderTextColor={PosColors.textSecondary}
                style={styles.input}
              />
              <Text style={styles.fieldLabel}>{t('customerNote.allergies')}</Text>
              <TextInput
                value={allergies}
                onChangeText={setAllergies}
                placeholder={t('customerNote.allergiesPlaceholder')}
                placeholderTextColor={PosColors.textSecondary}
                style={styles.input}
              />
              <Text style={styles.fieldLabel}>{t('customerNote.preferences')}</Text>
              <TextInput
                value={preferences}
                onChangeText={setPreferences}
                placeholder={t('customerNote.preferencesPlaceholder')}
                placeholderTextColor={PosColors.textSecondary}
                style={styles.input}
              />

              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={onClose}
                  style={[styles.button, styles.declineButton]}>
                  <Text style={styles.declineButtonText}>{t('customerNote.cancel')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={handleSave}
                  style={[styles.button, styles.confirmButton, busy && styles.buttonDisabled]}>
                  <Text style={styles.confirmButtonText}>{t('customerNote.save')}</Text>
                </Pressable>
              </View>
            </>
          )}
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
    width: 360,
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
  body: {
    color: PosColors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 4,
  },
  declinedNotice: {
    color: PosColors.textMuted,
    fontSize: 13,
    fontStyle: 'italic',
    marginBottom: 4,
  },
  fieldLabel: {
    color: PosColors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    marginTop: 2,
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
    marginTop: 8,
  },
  button: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineButton: {
    backgroundColor: PosColors.surfaceElevated,
  },
  declineButtonText: {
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
