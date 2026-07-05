import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { PosColors } from '@/constants/theme';
import { MenuItem } from '@/data/menu';
import {
  missingRequiredGroups,
  modifiersSurchargeBaht,
  normalizeMenuOptions,
  OptionGroup,
} from '@/data/menu-options';
import { useMoney } from '@/data/settings';

const QUANTITY_PRESETS = [1, 3, 5] as const;

type ItemOptionsModalProps = {
  item: MenuItem | null;
  itemName: string;
  onClose: () => void;
  onConfirm: (modifierNames: string[], unitPriceBaht: number) => void;
};

export function ItemOptionsModal({ item, itemName, onClose, onConfirm }: ItemOptionsModalProps) {
  const { t } = useTranslation();
  const money = useMoney();
  // Single-select groups store one name; multi-select groups store a set;
  // quantity groups store one "N unit" display string (see setQuantity).
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  // Raw digits typed per quantity group, kept separate from `picked` so the
  // number input shows what was typed rather than the "N unit" display text.
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({});

  const groups = useMemo(() => normalizeMenuOptions(item?.options), [item]);
  const selectedNames = useMemo(() => Object.values(picked).flat(), [picked]);
  const surcharge = useMemo(() => modifiersSurchargeBaht(groups, picked), [groups, picked]);
  const missing = useMemo(() => missingRequiredGroups(groups, picked), [groups, picked]);
  const canConfirm = missing.length === 0;

  if (!item) return null;

  const toggle = (groupName: string, mode: 'single' | 'multi', optionName: string) => {
    setPicked((current) => {
      const currentForGroup = current[groupName] ?? [];
      if (mode === 'single') {
        return { ...current, [groupName]: currentForGroup[0] === optionName ? [] : [optionName] };
      }
      const has = currentForGroup.includes(optionName);
      return {
        ...current,
        [groupName]: has ? currentForGroup.filter((n) => n !== optionName) : [...currentForGroup, optionName],
      };
    });
  };

  const setQuantity = (group: OptionGroup, raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    setQuantityDrafts((current) => ({ ...current, [group.group_name]: digits }));
    const n = parseInt(digits, 10);
    setPicked((current) => ({
      ...current,
      [group.group_name]: Number.isFinite(n) && n > 0 ? [`${n}${group.unit ? ` ${group.unit}` : ''}`] : [],
    }));
  };

  const handleConfirm = () => {
    if (!canConfirm) return;
    onConfirm(selectedNames, item.price + surcharge);
    setPicked({});
    setQuantityDrafts({});
  };

  const handleClose = () => {
    setPicked({});
    setQuantityDrafts({});
    onClose();
  };

  return (
    <Modal visible={item !== null} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{itemName}</Text>

          <ScrollView style={styles.groupsScroll} contentContainerStyle={styles.groupsContent}>
            {groups.map((group) => (
              <View key={group.group_id} style={styles.group}>
                <View style={styles.groupHeader}>
                  <Text style={styles.groupName}>{group.group_name}</Text>
                  {group.required && <Text style={styles.requiredTag}>{t('itemOptions.required')}</Text>}
                </View>
                {group.selection_mode === 'quantity' ? (
                  <View style={styles.optionsRow}>
                    {QUANTITY_PRESETS.map((n) => {
                      const active = quantityDrafts[group.group_name] === String(n);
                      return (
                        <Pressable
                          key={n}
                          accessibilityRole="button"
                          onPress={() => setQuantity(group, String(n))}
                          style={[styles.optionChip, active && styles.optionChipActive]}>
                          <Text style={[styles.optionChipText, active && styles.optionChipTextActive]}>{n}</Text>
                        </Pressable>
                      );
                    })}
                    <TextInput
                      value={quantityDrafts[group.group_name] ?? ''}
                      onChangeText={(text) => setQuantity(group, text)}
                      placeholder={t('itemOptions.customAmount')}
                      placeholderTextColor={PosColors.textSecondary}
                      keyboardType="numeric"
                      style={styles.quantityInput}
                    />
                  </View>
                ) : (
                  <View style={styles.optionsRow}>
                    {group.items.map((option) => {
                      const active = (picked[group.group_name] ?? []).includes(option.name);
                      return (
                        <Pressable
                          key={option.item_id}
                          accessibilityRole="button"
                          onPress={() => toggle(group.group_name, group.selection_mode as 'single' | 'multi', option.name)}
                          style={[styles.optionChip, active && styles.optionChipActive]}>
                          <Text style={[styles.optionChipText, active && styles.optionChipTextActive]}>
                            {option.name}
                            {option.price_delta > 0 ? ` +${money(option.price_delta)}` : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            ))}
          </ScrollView>

          <View style={styles.footer}>
            <Text style={styles.totalLabel}>{money(item.price + surcharge)}</Text>
            <View style={styles.footerButtons}>
              <Pressable accessibilityRole="button" onPress={handleClose} style={[styles.button, styles.cancelButton]}>
                <Text style={styles.cancelButtonText}>{t('shift.cancel')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={!canConfirm}
                onPress={handleConfirm}
                style={[styles.button, styles.confirmButton, !canConfirm && styles.buttonDisabled]}>
                <Text style={styles.confirmButtonText}>{t('itemOptions.addToOrder')}</Text>
              </Pressable>
            </View>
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
    width: 460,
    maxHeight: 560,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 20,
    padding: 24,
    gap: 4,
  },
  title: {
    color: PosColors.text,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 8,
  },
  groupsScroll: {
    flexGrow: 0,
  },
  groupsContent: {
    gap: 16,
    paddingBottom: 4,
  },
  group: {
    gap: 10,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  groupName: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  requiredTag: {
    color: PosColors.purple,
    fontSize: 12,
    fontWeight: '700',
  },
  optionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  optionChip: {
    paddingHorizontal: 16,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionChipActive: {
    borderColor: PosColors.purple,
    backgroundColor: PosColors.purple,
  },
  optionChipText: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
  optionChipTextActive: {
    color: PosColors.text,
  },
  quantityInput: {
    width: 90,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    paddingHorizontal: 12,
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: PosColors.border,
    paddingTop: 16,
    marginTop: 12,
    gap: 12,
  },
  totalLabel: {
    color: PosColors.green,
    fontSize: 24,
    fontWeight: '800',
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
  confirmButton: {
    backgroundColor: PosColors.green,
  },
  confirmButtonText: {
    color: PosColors.background,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
});
