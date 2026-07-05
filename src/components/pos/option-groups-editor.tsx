import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { PosColors } from '@/constants/theme';
import { OptionGroupInput, OptionItemInput } from '@/data/menu';

// Shared editor for aib_v2's option-group model (spice level, protein choice,
// etc.) — used both inline in the menu item modal and standalone in the
// option-templates modal, so this stays a pure controlled component with no
// save/fetch logic of its own.
type OptionGroupsEditorProps = {
  groups: OptionGroupInput[];
  onChange: (groups: OptionGroupInput[]) => void;
};

export function OptionGroupsEditor({ groups, onChange }: OptionGroupsEditorProps) {
  const { t } = useTranslation();

  const updateGroup = (index: number, patch: Partial<OptionGroupInput>) => {
    onChange(groups.map((g, i) => (i === index ? { ...g, ...patch } : g)));
  };

  const addGroup = () => {
    onChange([
      ...groups,
      { group_name: '', selection_mode: 'single', max_select: null, required: false, items: [] },
    ]);
  };

  const removeGroup = (index: number) => {
    onChange(groups.filter((_, i) => i !== index));
  };

  const addItem = (groupIndex: number) => {
    updateGroup(groupIndex, {
      items: [...groups[groupIndex].items, { name: '', price_delta: 0 }],
    });
  };

  const updateItem = (groupIndex: number, itemIndex: number, patch: Partial<OptionItemInput>) => {
    updateGroup(groupIndex, {
      items: groups[groupIndex].items.map((it, i) => (i === itemIndex ? { ...it, ...patch } : it)),
    });
  };

  const removeItem = (groupIndex: number, itemIndex: number) => {
    updateGroup(groupIndex, {
      items: groups[groupIndex].items.filter((_, i) => i !== itemIndex),
    });
  };

  return (
    <View style={styles.container}>
      {groups.map((group, gi) => (
        <View key={gi} style={styles.groupCard}>
          <View style={styles.groupHeaderRow}>
            <TextInput
              value={group.group_name}
              onChangeText={(text) => updateGroup(gi, { group_name: text })}
              placeholder={t('optionGroups.groupNamePlaceholder')}
              placeholderTextColor={PosColors.textSecondary}
              style={styles.groupNameInput}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => removeGroup(gi)}
              style={styles.removeGroupButton}>
              <Text style={styles.removeButtonText}>×</Text>
            </Pressable>
          </View>

          <View style={styles.groupControlsRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                updateGroup(gi, {
                  selection_mode: group.selection_mode === 'single' ? 'multi' : 'single',
                  max_select: group.selection_mode === 'single' ? null : 1,
                })
              }
              style={styles.modeToggle}>
              <Text style={styles.modeToggleText}>{t(`optionGroups.mode.${group.selection_mode}`)}</Text>
            </Pressable>

            {group.selection_mode === 'multi' && (
              <TextInput
                value={group.max_select != null ? String(group.max_select) : ''}
                onChangeText={(text) =>
                  updateGroup(gi, { max_select: text ? parseInt(text, 10) || null : null })
                }
                placeholder={t('optionGroups.maxSelectPlaceholder')}
                placeholderTextColor={PosColors.textSecondary}
                keyboardType="number-pad"
                style={styles.maxSelectInput}
              />
            )}

            <View style={styles.requiredRow}>
              <Text style={styles.requiredLabel}>{t('optionGroups.required')}</Text>
              <Switch
                value={group.required}
                onValueChange={(next) => updateGroup(gi, { required: next })}
                trackColor={{ false: PosColors.border, true: PosColors.green }}
                thumbColor={PosColors.text}
              />
            </View>
          </View>

          {group.items.map((item, ii) => (
            <View key={ii} style={styles.itemRow}>
              <TextInput
                value={item.name}
                onChangeText={(text) => updateItem(gi, ii, { name: text })}
                placeholder={t('optionGroups.itemNamePlaceholder')}
                placeholderTextColor={PosColors.textSecondary}
                style={styles.itemNameInput}
              />
              <TextInput
                value={item.price_delta ? String(item.price_delta) : ''}
                onChangeText={(text) => updateItem(gi, ii, { price_delta: parseFloat(text) || 0 })}
                placeholder="+0"
                placeholderTextColor={PosColors.textSecondary}
                keyboardType="decimal-pad"
                style={styles.itemPriceInput}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => removeItem(gi, ii)}
                style={styles.removeItemButton}>
                <Text style={styles.removeButtonText}>×</Text>
              </Pressable>
            </View>
          ))}

          <Pressable accessibilityRole="button" onPress={() => addItem(gi)} style={styles.addItemButton}>
            <Text style={styles.addItemButtonText}>{t('optionGroups.addItem')}</Text>
          </Pressable>
        </View>
      ))}

      <Pressable accessibilityRole="button" onPress={addGroup} style={styles.addGroupButton}>
        <Text style={styles.addGroupButtonText}>{t('optionGroups.addGroup')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  groupCard: {
    gap: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 14,
    padding: 12,
    backgroundColor: PosColors.surfaceElevated,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  groupNameInput: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surface,
    paddingHorizontal: 12,
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  removeGroupButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
  },
  removeButtonText: {
    color: PosColors.textSecondary,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 18,
  },
  groupControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modeToggle: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeToggleText: {
    color: PosColors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  maxSelectInput: {
    width: 70,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surface,
    paddingHorizontal: 10,
    color: PosColors.text,
    fontSize: 13,
  },
  requiredRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 'auto',
  },
  requiredLabel: {
    color: PosColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  itemNameInput: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surface,
    paddingHorizontal: 12,
    color: PosColors.text,
    fontSize: 14,
  },
  itemPriceInput: {
    width: 80,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surface,
    paddingHorizontal: 10,
    color: PosColors.text,
    fontSize: 14,
    textAlign: 'right',
  },
  removeItemButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addItemButton: {
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addItemButtonText: {
    color: PosColors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  addGroupButton: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.purple,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addGroupButtonText: {
    color: PosColors.purple,
    fontSize: 14,
    fontWeight: '700',
  },
});
