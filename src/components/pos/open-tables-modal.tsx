import { useTranslation } from 'react-i18next';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { PosColors } from '@/constants/theme';
import { BillSummary } from '@/data/order';
import { useMoney } from '@/data/settings';

type OpenTablesModalProps = {
  visible: boolean;
  bills: BillSummary[];
  activeBillId: string | null;
  onSelect: (bill: BillSummary) => void;
  onClose: () => void;
};

export function OpenTablesModal({ visible, bills, activeBillId, onSelect, onClose }: OpenTablesModalProps) {
  const { t } = useTranslation();
  const money = useMoney();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('tables.title')}</Text>

          {bills.length === 0 ? (
            <Text style={styles.emptyText}>{t('tables.empty')}</Text>
          ) : (
            <FlatList
              data={bills}
              keyExtractor={(bill) => bill.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                const active = item.id === activeBillId;
                return (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onSelect(item)}
                    style={[styles.row, active && styles.rowActive]}>
                    <Text style={styles.rowTable}>{t('order.table', { n: item.table_no })}</Text>
                    <Text style={styles.rowTotal}>{money(item.total / 100)}</Text>
                  </Pressable>
                );
              }}
            />
          )}

          <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>{t('shift.cancel')}</Text>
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
    width: 340,
    maxHeight: 460,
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
  emptyText: {
    color: PosColors.textSecondary,
    fontSize: 14,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: PosColors.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    paddingHorizontal: 14,
    height: 48,
  },
  rowActive: {
    borderColor: PosColors.purple,
  },
  rowTable: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  rowTotal: {
    color: PosColors.green,
    fontSize: 14,
    fontWeight: '700',
  },
  closeButton: {
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  closeButtonText: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
});
