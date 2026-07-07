import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { CustomerNoteModal } from '@/components/pos/customer-note-modal';
import {
  CheckIcon,
  ChevronDownIcon,
  CustomerNoteIcon,
  GridIcon,
  MinusIcon,
  PeopleIcon,
  PlusIcon,
  ReceiptIcon,
  XIcon,
} from '@/components/pos/icons';
import { MemberLookupModal } from '@/components/pos/member-lookup-modal';
import { PosColors } from '@/constants/theme';
import { setCustomerSessionNote, useCustomerSessionNote } from '@/data/customer-session';
import { Member } from '@/data/members';
import { computeTotals, lineTotal, OrderLine } from '@/data/order';
import { useMoney, useTaxInclusive, useTaxRatePercent, useTaxVisible } from '@/data/settings';

type OrderPanelProps = {
  lines: OrderLine[];
  tableNo: string;
  onChangeTable: (tableNo: string) => void;
  // Editing is locked once a bill is open on the backend — switching tables
  // mid-bill would strand the open bill on the old table.
  tableLocked: boolean;
  // null until a bill actually exists on the backend (before the first
  // send-to-kitchen/pay) — the customer note button is disabled until then
  // since there'd be nothing to key the note to.
  billId: string | null;
  attachedMember: Member | null;
  onAttachMember: (member: Member | null) => void;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
  onSendToKitchen: () => void;
  onPay: () => void;
  onOpenTables: () => void;
  busy?: boolean;
};

export function OrderPanel({
  lines,
  tableNo,
  onChangeTable,
  tableLocked,
  billId,
  attachedMember,
  onAttachMember,
  onIncrement,
  onDecrement,
  onSendToKitchen,
  onPay,
  onOpenTables,
  busy = false,
}: OrderPanelProps) {
  const { t } = useTranslation();
  const money = useMoney();
  const taxRatePercent = useTaxRatePercent();
  const taxInclusive = useTaxInclusive();
  const taxVisible = useTaxVisible();
  const { subtotal, tax, total } = computeTotals(lines, taxRatePercent / 100, taxInclusive);
  const hasLines = lines.length > 0 && !busy;
  const [editingTable, setEditingTable] = useState(false);
  const [tableDraft, setTableDraft] = useState(tableNo);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [showMemberModal, setShowMemberModal] = useState(false);
  const note = useCustomerSessionNote(billId);

  const handleSendToKitchen = () => {
    if (!hasLines) return;
    onSendToKitchen();
  };

  const handlePay = () => {
    if (!hasLines) return;
    onPay();
  };

  const commitTable = () => {
    const next = tableDraft.trim();
    if (next) onChangeTable(next);
    setEditingTable(false);
  };

  const handleDeclineNote = () => {
    if (billId) setCustomerSessionNote(billId, { consented: false });
    setShowNoteModal(false);
  };

  const handleSaveNote = (fields: { name: string; allergies: string; preferences: string }) => {
    if (billId) setCustomerSessionNote(billId, { consented: true, ...fields });
    setShowNoteModal(false);
  };

  return (
    <View style={styles.panel}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>{t('order.currentOrder')}</Text>
          {editingTable ? (
            <TextInput
              value={tableDraft}
              onChangeText={setTableDraft}
              onSubmitEditing={commitTable}
              onBlur={commitTable}
              autoFocus
              style={styles.tableInput}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('accessibility.changeTable')}
              disabled={tableLocked}
              onPress={() => {
                setTableDraft(tableNo);
                setEditingTable(true);
              }}
              style={styles.tableRow}>
              <Text style={styles.tableLabel}>{t('order.table', { n: tableNo })}</Text>
              {!tableLocked && <ChevronDownIcon size={18} color={PosColors.textSecondary} />}
            </Pressable>
          )}
        </View>

        <View style={styles.headerButtons}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('accessibility.openTables')}
            onPress={onOpenTables}
            style={styles.guestsButton}>
            <GridIcon size={18} color={PosColors.textSecondary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('accessibility.guests')}
            onPress={() => {}}
            style={styles.guestsButton}>
            <PeopleIcon size={18} color={PosColors.textSecondary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('accessibility.customerNote')}
            disabled={!billId}
            onPress={() => setShowNoteModal(true)}
            style={[
              styles.guestsButton,
              note?.consented === true && styles.noteButtonActive,
              !billId && styles.noteButtonDisabled,
            ]}>
            <CustomerNoteIcon
              size={18}
              color={note?.consented === true ? PosColors.background : PosColors.textSecondary}
            />
          </Pressable>
        </View>
      </View>

      <View style={styles.memberRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowMemberModal(true)}
          style={styles.memberRowMain}>
          <PeopleIcon size={16} color={attachedMember ? PosColors.purple : PosColors.textSecondary} />
          <Text
            style={[styles.memberRowText, attachedMember && styles.memberRowTextActive]}
            numberOfLines={1}>
            {attachedMember
              ? t('order.memberAttached', { name: attachedMember.name, balance: attachedMember.points_balance })
              : t('order.attachMember')}
          </Text>
        </Pressable>
        {attachedMember && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('order.removeMember')}
            onPress={() => onAttachMember(null)}
            style={styles.memberRemoveButton}>
            <XIcon size={12} color={PosColors.textMuted} />
          </Pressable>
        )}
      </View>

      <ScrollView style={styles.lineList} contentContainerStyle={styles.lineListContent}>
        {lines.map((line) => (
          <View key={line.id} style={styles.lineRow}>
            <View style={styles.lineInfo}>
              <Text style={styles.lineName}>{line.name}</Text>
              {line.modifiers.length > 0 && (
                <Text style={styles.lineModifiers}>{line.modifiers.join(', ')}</Text>
              )}
              <Text style={styles.lineTotal}>
                {money(lineTotal(line.unitPrice, line.qty))}
              </Text>
            </View>

            <View style={styles.stepper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('accessibility.decreaseQuantity', { name: line.name })}
                onPress={() => onDecrement(line.id)}
                style={[styles.stepperButton, styles.stepperButtonMinus]}>
                <MinusIcon size={14} color={PosColors.text} />
              </Pressable>
              <Text style={styles.qty}>{line.qty}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('accessibility.increaseQuantity', { name: line.name })}
                onPress={() => onIncrement(line.id)}
                style={[styles.stepperButton, styles.stepperButtonPlus]}>
                <PlusIcon size={14} color={PosColors.text} />
              </Pressable>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.summary}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>{t('order.subtotal')}</Text>
          <Text style={styles.summaryValue}>{money(subtotal)}</Text>
        </View>
        {taxVisible && (
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              {t(taxInclusive ? 'order.taxInclusive' : 'order.tax', { rate: taxRatePercent })}
            </Text>
            <Text style={styles.summaryValue}>{money(tax)}</Text>
          </View>
        )}
        <View style={styles.summaryRow}>
          <Text style={styles.totalLabel}>{t('order.total')}</Text>
          <Text style={styles.totalValue}>{money(total)}</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.sendToKitchen')}
          disabled={!hasLines}
          onPress={handleSendToKitchen}
          style={[styles.actionButton, styles.sendButton, !hasLines && styles.disabledButton]}>
          <CheckIcon size={18} color={PosColors.background} />
          <Text style={styles.sendButtonText}>{t('order.sendToKitchen')}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.payAndPrint')}
          disabled={!hasLines}
          onPress={handlePay}
          style={[styles.actionButton, styles.payButton, !hasLines && styles.disabledButton]}>
          <ReceiptIcon size={18} color={PosColors.text} />
          <Text style={styles.payButtonText}>{t('order.payAndPrint')}</Text>
        </Pressable>
      </View>

      <CustomerNoteModal
        visible={showNoteModal}
        note={note}
        onClose={() => setShowNoteModal(false)}
        onDecline={handleDeclineNote}
        onSave={handleSaveNote}
      />

      <MemberLookupModal
        visible={showMemberModal}
        onClose={() => setShowMemberModal(false)}
        onSelect={(member) => {
          onAttachMember(member);
          setShowMemberModal(false);
        }}
      />
    </View>
  );
}

const PANEL_WIDTH = 416;

const styles = StyleSheet.create({
  panel: {
    width: PANEL_WIDTH,
    backgroundColor: PosColors.surface,
    borderLeftWidth: 1,
    borderLeftColor: PosColors.border,
    paddingTop: 20,
    paddingHorizontal: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headerText: {
    gap: 4,
  },
  eyebrow: {
    color: PosColors.textMuted,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tableLabel: {
    color: PosColors.text,
    fontSize: 32,
    fontWeight: '700',
  },
  tableInput: {
    color: PosColors.text,
    fontSize: 32,
    fontWeight: '700',
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 2,
    minWidth: 120,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  guestsButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteButtonActive: {
    backgroundColor: PosColors.purple,
  },
  noteButtonDisabled: {
    opacity: 0.4,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  memberRowMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  memberRowText: {
    flex: 1,
    color: PosColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  memberRowTextActive: {
    color: PosColors.text,
  },
  memberRemoveButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  lineList: {
    flex: 1,
  },
  lineListContent: {
    gap: 16,
    paddingBottom: 8,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: PosColors.border,
    paddingBottom: 14,
  },
  lineInfo: {
    flex: 1,
    gap: 2,
    paddingRight: 12,
  },
  lineName: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  lineModifiers: {
    color: PosColors.textSecondary,
    fontSize: 15,
  },
  lineTotal: {
    color: PosColors.green,
    fontSize: 19,
    fontWeight: '700',
    marginTop: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepperButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperButtonMinus: {
    backgroundColor: PosColors.surfaceElevated,
  },
  stepperButtonPlus: {
    backgroundColor: PosColors.purple,
  },
  qty: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '700',
    minWidth: 26,
    textAlign: 'center',
  },
  summary: {
    borderTopWidth: 1,
    borderTopColor: PosColors.border,
    paddingVertical: 14,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    color: PosColors.textSecondary,
    fontSize: 18,
  },
  summaryValue: {
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '600',
  },
  totalLabel: {
    color: PosColors.textSecondary,
    fontSize: 20,
    fontWeight: '700',
  },
  totalValue: {
    color: PosColors.text,
    fontSize: 30,
    fontWeight: '800',
  },
  actions: {
    gap: 12,
    paddingBottom: 20,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 58,
    borderRadius: 14,
  },
  sendButton: {
    backgroundColor: PosColors.green,
  },
  sendButtonText: {
    color: PosColors.background,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  payButton: {
    backgroundColor: PosColors.purple,
  },
  payButtonText: {
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  disabledButton: {
    opacity: 0.4,
  },
});
