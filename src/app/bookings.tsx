import { ComponentProps, useCallback, useEffect, useMemo, useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { Path as SvgPath, Svg as SvgRoot } from 'react-native-svg';

import { PencilIcon, PeopleIcon, PlusIcon } from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import { Booking, createBooking, deleteBooking, listBookings, updateBooking } from '@/data/bookings';

// ── inline icons (no icon library; matches src/components/pos/icons.tsx style) ──

function BackIcon({ size = 20, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <SvgRoot width={size} height={size} viewBox="0 0 24 24" fill="none">
      <SvgPath
        d="M15 5L8 12L15 19"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </SvgRoot>
  );
}

function TrashIcon({ size = 18, color = '#F87171' }: { size?: number; color?: string }) {
  return (
    <SvgRoot width={size} height={size} viewBox="0 0 24 24" fill="none">
      <SvgPath d="M4.5 6.5H19.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <SvgPath
        d="M9.5 6.5V4.5C9.5 3.9 9.9 3.5 10.5 3.5H13.5C14.1 3.5 14.5 3.9 14.5 4.5V6.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <SvgPath
        d="M6.5 6.5L7.3 19.1C7.35 19.9 8 20.5 8.8 20.5H15.2C16 20.5 16.65 19.9 16.7 19.1L17.5 6.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <SvgPath d="M10.2 10V17" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <SvgPath d="M13.8 10V17" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </SvgRoot>
  );
}

// ── booking form (shared by "new" and "edit") ────────────────────────────────

// null = closed; { booking: null } = create; { booking } = edit that booking.
type FormTarget = { booking: Booking | null } | null;

type BookingDraft = {
  table: string;
  customer: string;
  phone: string;
  guests: string;
  date: string;
  time: string;
  note: string;
};

const EMPTY_DRAFT: BookingDraft = {
  table: '',
  customer: '',
  phone: '',
  guests: '2',
  date: '',
  time: '',
  note: '',
};

type FieldProps = { label: string; containerStyle?: StyleProp<ViewStyle> } & ComponentProps<
  typeof TextInput
>;

// Module-level (not nested in the modal) so the TextInput isn't remounted —
// and the keyboard dismissed — on every keystroke.
function Field({ label, containerStyle, style, ...inputProps }: FieldProps) {
  return (
    <View style={[styles.field, containerStyle]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={PosColors.textMuted}
        {...inputProps}
        style={[styles.fieldInput, style]}
      />
    </View>
  );
}

function BookingFormModal({
  target,
  busy,
  onClose,
  onSave,
}: {
  target: FormTarget;
  busy: boolean;
  onClose: () => void;
  onSave: (input: Omit<Booking, 'id'>) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<BookingDraft>(EMPTY_DRAFT);

  useEffect(() => {
    if (!target) return;
    const b = target.booking;
    setDraft(
      b
        ? {
            table: b.table,
            customer: b.customer,
            phone: b.phone,
            guests: String(b.guests),
            date: b.date,
            time: b.time,
            note: b.note ?? '',
          }
        : EMPTY_DRAFT
    );
  }, [target]);

  const set = (key: keyof BookingDraft) => (value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const canSave = draft.table.trim().length > 0 && draft.customer.trim().length > 0 && !busy;

  const handleSave = () => {
    if (!canSave) return;
    const guests = parseInt(draft.guests, 10);
    onSave({
      table: draft.table.trim(),
      customer: draft.customer.trim(),
      phone: draft.phone.trim(),
      guests: Number.isFinite(guests) && guests > 0 ? guests : 1,
      date: draft.date.trim(),
      time: draft.time.trim(),
      note: draft.note.trim() || undefined,
    });
  };

  return (
    <Modal visible={target !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {target?.booking ? t('bookings.editBooking') : t('bookings.newBooking')}
          </Text>

          <ScrollView style={styles.formScroll} contentContainerStyle={styles.formContent}>
            <View style={styles.fieldRow}>
              <Field
                label={t('bookings.fieldTable')}
                containerStyle={styles.fieldHalf}
                value={draft.table}
                onChangeText={set('table')}
              />
              <Field
                label={t('bookings.fieldGuests')}
                containerStyle={styles.fieldHalf}
                value={draft.guests}
                onChangeText={(v) => set('guests')(v.replace(/[^0-9]/g, ''))}
                keyboardType="numeric"
              />
            </View>
            <Field
              label={t('bookings.fieldCustomer')}
              value={draft.customer}
              onChangeText={set('customer')}
            />
            <Field
              label={t('bookings.fieldPhone')}
              value={draft.phone}
              onChangeText={set('phone')}
              keyboardType="phone-pad"
            />
            {/* Free-form strings on purpose — matches aib_v2's own Bookings UI,
                which stores date/time as plain text, not Date objects. */}
            <View style={styles.fieldRow}>
              <Field
                label={t('bookings.fieldDate')}
                containerStyle={styles.fieldHalf}
                value={draft.date}
                onChangeText={set('date')}
                placeholder={t('bookings.datePlaceholder')}
              />
              <Field
                label={t('bookings.fieldTime')}
                containerStyle={styles.fieldHalf}
                value={draft.time}
                onChangeText={set('time')}
                placeholder={t('bookings.timePlaceholder')}
              />
            </View>
            <Field
              label={t('bookings.fieldNote')}
              value={draft.note}
              onChangeText={set('note')}
              placeholder={t('bookings.notePlaceholder')}
              multiline
              style={styles.noteInput}
            />
          </ScrollView>

          <View style={styles.footerButtons}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={[styles.button, styles.cancelButton]}>
              <Text style={styles.cancelButtonText}>{t('bookings.cancel')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!canSave}
              onPress={handleSave}
              style={[styles.button, styles.saveButton, !canSave && styles.buttonDisabled]}>
              <Text style={styles.saveButtonText}>{t('bookings.save')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ── screen ───────────────────────────────────────────────────────────────────

export default function BookingsScreen() {
  const { t } = useTranslation();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [formTarget, setFormTarget] = useState<FormTarget>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBookings(await listBookings());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // date/time are free-form strings (same as aib_v2), so this is a best-effort
  // lexicographic sort, not guaranteed chronological order.
  const sorted = useMemo(
    () => [...bookings].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [bookings]
  );

  const handleSave = async (input: Omit<Booking, 'id'>) => {
    if (!formTarget) return;
    setBusy(true);
    try {
      if (formTarget.booking) await updateBooking(formTarget.booking.id, input);
      else await createBooking(input);
      setFormTarget(null);
      await load();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = (booking: Booking) => {
    Alert.alert(
      t('bookings.deleteConfirmTitle'),
      t('bookings.deleteConfirmMessage', { customer: booking.customer, table: booking.table }),
      [
        { text: t('bookings.cancel'), style: 'cancel' },
        {
          text: t('bookings.delete'),
          style: 'destructive',
          onPress: async () => {
            await deleteBooking(booking.id);
            await load();
          },
        },
      ]
    );
  };

  const openTable = (booking: Booking) => {
    // presetTick makes each press distinct even for the same table, so
    // index.tsx's effect re-fires on repeat presses (identical params
    // wouldn't otherwise change the useEffect dependency).
    router.push({
      pathname: '/',
      params: { presetTable: booking.table, presetTick: String(Date.now()) },
    });
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('bookings.back')}
          onPress={() => router.back()}
          style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>{t('bookings.title')}</Text>
          <Text style={styles.subtitle}>{t('bookings.subtitle', { count: bookings.length })}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setFormTarget({ booking: null })}
          style={styles.newButton}>
          <PlusIcon size={18} />
          <Text style={styles.newButtonText}>{t('bookings.newBooking')}</Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('bookings.loading')}</Text>
        </View>
      ) : sorted.length === 0 ? (
        <View style={styles.centerMessage}>
          <Text style={styles.messageText}>{t('bookings.empty')}</Text>
        </View>
      ) : (
        <FlatList
          data={sorted}
          keyExtractor={(booking) => booking.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.rowMain}>
                <View style={styles.rowTitleLine}>
                  <Text style={styles.rowTable}>{t('order.table', { n: item.table })}</Text>
                  <View style={styles.guestsPill}>
                    <PeopleIcon size={14} color={PosColors.textSecondary} />
                    <Text style={styles.guestsPillText}>{item.guests}</Text>
                  </View>
                </View>
                <Text style={styles.rowCustomer} numberOfLines={1}>
                  {item.customer}
                  {item.phone ? ` · ${item.phone}` : ''}
                </Text>
                {item.note ? (
                  <Text style={styles.rowNote} numberOfLines={1}>
                    {item.note}
                  </Text>
                ) : null}
              </View>

              <View style={styles.rowWhen}>
                <Text style={styles.rowDate}>{item.date}</Text>
                <Text style={styles.rowTime}>{item.time}</Text>
              </View>

              <View style={styles.rowActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => openTable(item)}
                  style={styles.openButton}>
                  <Text style={styles.openButtonText}>{t('bookings.openTable')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('bookings.edit')}
                  onPress={() => setFormTarget({ booking: item })}
                  style={styles.iconButton}>
                  <PencilIcon size={18} color={PosColors.text} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('bookings.delete')}
                  onPress={() => handleDelete(item)}
                  style={styles.iconButton}>
                  <TrashIcon />
                </Pressable>
              </View>
            </View>
          )}
        />
      )}

      <BookingFormModal
        target={formTarget}
        busy={busy}
        onClose={() => setFormTarget(null)}
        onSave={handleSave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PosColors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 28,
    paddingTop: 24,
    paddingBottom: 16,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: PosColors.text,
    fontSize: 32,
    fontWeight: '800',
  },
  subtitle: {
    color: PosColors.textSecondary,
    fontSize: 16,
  },
  newButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: PosColors.purple,
  },
  newButtonText: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  list: {
    paddingHorizontal: 28,
    paddingBottom: 24,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    minHeight: 76,
  },
  rowMain: {
    flex: 1.4,
    gap: 3,
  },
  rowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowTable: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '800',
  },
  guestsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 999,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  guestsPillText: {
    color: PosColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  rowCustomer: {
    color: PosColors.textSecondary,
    fontSize: 15,
  },
  rowNote: {
    color: PosColors.textMuted,
    fontSize: 13,
  },
  rowWhen: {
    flex: 1,
    alignItems: 'flex-end',
    gap: 2,
  },
  rowDate: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  rowTime: {
    color: PosColors.textSecondary,
    fontSize: 14,
  },
  rowActions: {
    flexDirection: 'row',
    gap: 8,
  },
  openButton: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: PosColors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openButtonText: {
    color: PosColors.background,
    fontSize: 15,
    fontWeight: '800',
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerMessage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  messageText: {
    color: PosColors.textSecondary,
    fontSize: 15,
  },
  // ── form modal ──
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(6,8,16,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: 480,
    maxHeight: 600,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 20,
    padding: 24,
    gap: 16,
  },
  cardTitle: {
    color: PosColors.text,
    fontSize: 22,
    fontWeight: '800',
  },
  formScroll: {
    flexGrow: 0,
  },
  formContent: {
    gap: 14,
    paddingBottom: 4,
  },
  fieldRow: {
    flexDirection: 'row',
    gap: 12,
  },
  field: {
    gap: 6,
  },
  fieldHalf: {
    flex: 1,
  },
  fieldLabel: {
    color: PosColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  fieldInput: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    paddingHorizontal: 14,
    color: PosColors.text,
    fontSize: 16,
  },
  noteInput: {
    height: 76,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  footerButtons: {
    flexDirection: 'row',
    gap: 10,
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
    backgroundColor: PosColors.green,
  },
  saveButtonText: {
    color: PosColors.background,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
});
