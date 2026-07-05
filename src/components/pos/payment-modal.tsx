import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { PosColors } from '@/constants/theme';
import { fetchPromptPayQr, PaymentMethod } from '@/data/order';
import { useMoney } from '@/data/settings';

type PaymentModalProps = {
  visible: boolean;
  billId: string | null;
  totalBaht: number;
  onCancel: () => void;
  onConfirm: (method: PaymentMethod, amountSatang: number) => void;
  busy?: boolean;
};

const METHODS: PaymentMethod[] = ['cash', 'credit_card', 'promptpay'];

export function PaymentModal({
  visible,
  billId,
  totalBaht,
  onCancel,
  onConfirm,
  busy = false,
}: PaymentModalProps) {
  const { t } = useTranslation();
  const money = useMoney();
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [receivedInput, setReceivedInput] = useState('');
  const [qrDataUri, setQrDataUri] = useState<string | null>(null);
  const [qrError, setQrError] = useState(false);
  const [qrLoading, setQrLoading] = useState(false);

  // Fetch the real PromptPay QR (pre-filled with the bill total) the moment
  // staff picks that method — the restaurant may have no promptpay_id
  // configured, in which case fall back silently to the plain method label.
  useEffect(() => {
    if (!visible || method !== 'promptpay' || !billId) {
      setQrDataUri(null);
      setQrError(false);
      return;
    }
    let cancelled = false;
    setQrLoading(true);
    setQrError(false);
    fetchPromptPayQr(billId)
      .then((qr) => {
        if (!cancelled) setQrDataUri(qr.qr_data_uri);
      })
      .catch(() => {
        if (!cancelled) setQrError(true);
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, method, billId]);

  const totalSatang = Math.round(totalBaht * 100);
  const receivedSatang = Math.round((parseFloat(receivedInput || '0') || 0) * 100);
  const changeSatang = receivedSatang - totalSatang;
  const shortfall = method === 'cash' && receivedSatang > 0 && receivedSatang < totalSatang;
  const canConfirm = (method !== 'cash' || receivedSatang >= totalSatang) && !busy;

  const handleConfirm = () => {
    if (!canConfirm) return;
    onConfirm(method, method === 'cash' ? receivedSatang : totalSatang);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('payment.title')}</Text>
          <Text style={styles.total}>{money(totalBaht)}</Text>

          <View style={styles.methodRow}>
            {METHODS.map((m) => {
              const active = m === method;
              return (
                <Pressable
                  key={m}
                  accessibilityRole="button"
                  onPress={() => setMethod(m)}
                  style={[styles.methodButton, active && styles.methodButtonActive]}>
                  <Text style={[styles.methodButtonText, active && styles.methodButtonTextActive]}>
                    {t(`payment.method.${m}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {method === 'cash' ? (
            <>
              <TextInput
                value={receivedInput}
                onChangeText={setReceivedInput}
                placeholder={t('payment.receivedPlaceholder')}
                placeholderTextColor={PosColors.textSecondary}
                keyboardType="numeric"
                style={[styles.input, shortfall && styles.inputError]}
              />
              {shortfall ? (
                <Text style={styles.errorText}>
                  {t('payment.shortfall', { amount: money(-changeSatang / 100) })}
                </Text>
              ) : receivedSatang >= totalSatang && receivedSatang > 0 ? (
                <Text style={styles.changeText}>
                  {t('payment.change', { amount: money(changeSatang / 100) })}
                </Text>
              ) : null}
            </>
          ) : method === 'promptpay' ? (
            <View style={styles.qrBox}>
              {qrLoading ? (
                <Text style={styles.qrStatusText}>{t('payment.qrLoading')}</Text>
              ) : qrDataUri ? (
                <Image source={{ uri: qrDataUri }} style={styles.qrImage} resizeMode="contain" />
              ) : (
                <Text style={styles.qrStatusText}>{t('payment.qrUnavailable')}</Text>
              )}
            </View>
          ) : null}

          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={onCancel} style={[styles.button, styles.cancelButton]}>
              <Text style={styles.cancelButtonText}>{t('shift.cancel')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!canConfirm}
              onPress={handleConfirm}
              style={[styles.button, styles.confirmButton, !canConfirm && styles.buttonDisabled]}>
              <Text style={styles.confirmButtonText}>
                {busy ? t('payment.confirming') : t('payment.confirmButton')}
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
  },
  total: {
    color: PosColors.green,
    fontSize: 32,
    fontWeight: '800',
    marginBottom: 4,
  },
  methodRow: {
    flexDirection: 'row',
    gap: 8,
  },
  methodButton: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  methodButtonActive: {
    borderColor: PosColors.purple,
    backgroundColor: PosColors.surfaceElevated,
  },
  methodButtonText: {
    color: PosColors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  methodButtonTextActive: {
    color: PosColors.text,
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
  inputError: {
    borderColor: '#e05252',
  },
  errorText: {
    color: '#e05252',
    fontSize: 13,
  },
  changeText: {
    color: PosColors.green,
    fontSize: 13,
    fontWeight: '700',
  },
  qrBox: {
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PosColors.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  qrImage: {
    width: 180,
    height: 180,
    borderRadius: 8,
  },
  qrStatusText: {
    color: PosColors.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 16,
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
    backgroundColor: PosColors.purple,
  },
  confirmButtonText: {
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
});
