import { useEffect, useRef, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Path, Rect, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import { useAiWaitress } from '@/data/ai-waitress';
import { speak, useVoiceRecorder } from '@/data/ai-voice';
import { useMoney } from '@/data/settings';

function MicIcon({ size = 28, color = PosColors.text, active = false }: { size?: number; color?: string; active?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="9" y="2" width="6" height="11" rx="3" fill={active ? color : 'none'} stroke={color} strokeWidth={1.8} />
      <Path d="M5 10a7 7 0 0 0 14 0M12 17v4M9 21h6" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  );
}

type AiWaitressModalProps = {
  visible: boolean;
  onClose: () => void;
  tableNo: string;
};

const DEVICE_ID = 'kiosk';

// Self-contained AI Waitress ordering flow, deliberately kept separate from
// kiosk.tsx's own manual-tap cart (OrderLine[]/openBill/addOrderItem) — a
// confirmed WS draft is committed server-side by aib_v2's /api/ai/pos/live
// handler directly (creates the bill itself), not through this app's own
// REST order-placement path, so merging the two cart states would be
// fighting two different sources of truth for no benefit.
export function AiWaitressModal({ visible, onClose, tableNo }: AiWaitressModalProps) {
  const money = useMoney();
  const {
    connected,
    thinking,
    replyText,
    cards,
    draftItems,
    errorMessage,
    committedCount,
    sendMessage,
    orderCard,
    confirmDraft,
  } = useAiWaitress(DEVICE_ID, tableNo);
  const { start, stopAndTranscribe } = useVoiceRecorder();
  const [isRecording, setIsRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const lastSpokenRef = useRef('');
  const lastCommittedRef = useRef(0);

  // Speak each finalized reply exactly once.
  useEffect(() => {
    if (!thinking && replyText && replyText !== lastSpokenRef.current) {
      lastSpokenRef.current = replyText;
      speak(replyText).catch(() => {});
    }
  }, [thinking, replyText]);

  // Brief success flash on commit — mirrors kiosk.tsx's own placedOrder
  // confirmation pattern, just scoped to this modal instead of a full-screen take-over.
  useEffect(() => {
    if (committedCount > lastCommittedRef.current) {
      lastCommittedRef.current = committedCount;
      setShowSuccess(true);
      const id = setTimeout(() => setShowSuccess(false), 4000);
      return () => clearTimeout(id);
    }
  }, [committedCount]);

  if (!visible) return null;

  const handleMicPress = async () => {
    if (isRecording) {
      setIsRecording(false);
      setBusy(true);
      try {
        const transcript = await stopAndTranscribe();
        if (transcript.trim()) sendMessage(transcript);
      } catch (e) {
        Alert.alert('เกิดข้อผิดพลาด', e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      await start();
      setIsRecording(true);
    } catch (e) {
      Alert.alert('ใช้ไมโครโฟนไม่ได้', e instanceof Error ? e.message : String(e));
    }
  };

  const submitText = () => {
    const text = textInput.trim();
    if (!text) return;
    sendMessage(text);
    setTextInput('');
  };

  const draftTotal = draftItems.reduce(
    (sum, it) => sum + ((it.resolved_item?.unit_price_satang ?? 0) / 100) * (it.quantity ?? 1),
    0
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>AI ไอบี้ — สั่งอาหารด้วยเสียง</Text>
            <View style={[styles.connDot, { backgroundColor: connected ? PosColors.green : PosColors.red }]} />
          </View>

          {showSuccess ? (
            <View style={styles.successBox}>
              <Text style={styles.successText}>ส่งออเดอร์เข้าครัวเรียบร้อยแล้ว 🎉</Text>
            </View>
          ) : (
            <>
              <ScrollView style={styles.replyBox}>
                <Text style={styles.replyText}>
                  {thinking
                    ? 'กำลังคิด...'
                    : replyText || 'กดไมค์แล้วพูดสั่งอาหารได้เลยค่ะ เช่น "ขอผัดกะเพราหมู 1 ที่"'}
                </Text>
                {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
              </ScrollView>

              {cards.length > 0 && (
                <ScrollView horizontal style={styles.cardsRow} showsHorizontalScrollIndicator={false}>
                  {cards.map((c, i) => (
                    <Pressable
                      key={c.id ?? i}
                      accessibilityRole="button"
                      onPress={() => orderCard(c)}
                      style={styles.suggestionChip}>
                      <Text style={styles.suggestionChipText}>{c.name}</Text>
                      {c.price_baht != null && <Text style={styles.suggestionChipPrice}>{money(c.price_baht)}</Text>}
                    </Pressable>
                  ))}
                </ScrollView>
              )}

              {draftItems.length > 0 && (
                <View style={styles.draftBox}>
                  {draftItems.map((it, i) => (
                    <View key={i} style={styles.draftRow}>
                      <Text style={styles.draftRowText}>
                        {it.resolved_item?.name ?? it.item_hint} × {it.quantity ?? 1}
                      </Text>
                      <Text style={styles.draftRowPrice}>
                        {money(((it.resolved_item?.unit_price_satang ?? 0) / 100) * (it.quantity ?? 1))}
                      </Text>
                    </View>
                  ))}
                  <View style={styles.draftTotalRow}>
                    <Text style={styles.draftTotalLabel}>รวม</Text>
                    <Text style={styles.draftTotalValue}>{money(draftTotal)}</Text>
                  </View>
                  <Pressable accessibilityRole="button" onPress={() => confirmDraft(draftItems)} style={styles.confirmButton}>
                    <Text style={styles.confirmButtonText}>ยืนยันออเดอร์</Text>
                  </Pressable>
                </View>
              )}

              <View style={styles.inputRow}>
                <TextInput
                  value={textInput}
                  onChangeText={setTextInput}
                  onSubmitEditing={submitText}
                  placeholder="พิมพ์สั่งอาหาร..."
                  placeholderTextColor={PosColors.textMuted}
                  style={styles.textInput}
                />
                <Pressable accessibilityRole="button" onPress={submitText} style={styles.sendButton}>
                  <Text style={styles.sendButtonText}>ส่ง</Text>
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={handleMicPress}
                style={[styles.micButton, isRecording && styles.micButtonActive, busy && styles.micButtonDisabled]}>
                <MicIcon size={32} color={PosColors.text} active={isRecording} />
                <Text style={styles.micButtonText}>
                  {busy ? 'กำลังฟัง...' : isRecording ? 'แตะเพื่อหยุดพูด' : 'แตะเพื่อพูด'}
                </Text>
              </Pressable>
            </>
          )}

          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>ปิด</Text>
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
    width: 420,
    maxHeight: '85%',
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: PosColors.text,
    fontSize: 21,
    fontWeight: '800',
  },
  connDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  successBox: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  successText: {
    color: PosColors.green,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  replyBox: {
    maxHeight: 110,
    backgroundColor: PosColors.surfaceElevated,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PosColors.border,
    padding: 14,
  },
  replyText: {
    color: PosColors.text,
    fontSize: 18,
    lineHeight: 26,
  },
  errorText: {
    color: PosColors.red,
    fontSize: 15,
    marginTop: 6,
  },
  cardsRow: {
    flexGrow: 0,
  },
  suggestionChip: {
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 8,
    minWidth: 100,
  },
  suggestionChipText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  suggestionChipPrice: {
    color: PosColors.green,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  draftBox: {
    backgroundColor: PosColors.surfaceElevated,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PosColors.border,
    padding: 14,
    gap: 8,
  },
  draftRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  draftRowText: {
    color: PosColors.text,
    fontSize: 17,
    flex: 1,
  },
  draftRowPrice: {
    color: PosColors.textSecondary,
    fontSize: 16,
    fontWeight: '700',
  },
  draftTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: PosColors.border,
    paddingTop: 8,
    marginTop: 2,
  },
  draftTotalLabel: {
    color: PosColors.textSecondary,
    fontSize: 17,
    fontWeight: '700',
  },
  draftTotalValue: {
    color: PosColors.green,
    fontSize: 19,
    fontWeight: '800',
  },
  confirmButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: PosColors.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  confirmButtonText: {
    color: PosColors.background,
    fontSize: 18,
    fontWeight: '800',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  textInput: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    paddingHorizontal: 14,
    color: PosColors.text,
    fontSize: 17,
  },
  sendButton: {
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: PosColors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  micButton: {
    height: 64,
    borderRadius: 16,
    backgroundColor: PosColors.purple,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  micButtonActive: {
    backgroundColor: PosColors.red,
  },
  micButtonDisabled: {
    opacity: 0.5,
  },
  micButtonText: {
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '800',
  },
  closeButton: {
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    color: PosColors.textSecondary,
    fontSize: 15,
    fontWeight: '700',
  },
});
