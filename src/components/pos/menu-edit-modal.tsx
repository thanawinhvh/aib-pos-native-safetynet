import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { OptionGroupsEditor } from '@/components/pos/option-groups-editor';
import { OptionTemplatesModal } from '@/components/pos/option-templates-modal';
import { PosColors } from '@/constants/theme';
import { MenuCategory, MenuItem, MenuItemInput, OptionGroupInput } from '@/data/menu';

type MenuEditModalProps = {
  item: MenuItem | null;
  isNew?: boolean;
  categories: MenuCategory[];
  onClose: () => void;
  onSave: (itemId: string | null, changes: MenuItemInput) => Promise<void>;
  onDelete?: (itemId: string) => Promise<void>;
};

const TAG_OPTIONS = ['featured', 'bestseller', 'promo'] as const;
type PromoMode = 'none' | 'percent' | 'baht';

export function MenuEditModal({
  item,
  isNew = false,
  categories,
  onClose,
  onSave,
  onDelete,
}: MenuEditModalProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [nameTh, setNameTh] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [extraCategories, setExtraCategories] = useState<string[]>([]);
  const [available, setAvailable] = useState(true);
  const [description, setDescription] = useState('');
  const [descriptionTh, setDescriptionTh] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [stock, setStock] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [promoMode, setPromoMode] = useState<PromoMode>('none');
  const [promoValue, setPromoValue] = useState('');
  const [options, setOptions] = useState<OptionGroupInput[]>([]);
  const [templatesModalVisible, setTemplatesModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const visible = isNew || item !== null;

  // Reset the draft fields whenever a new item is opened for editing, or a
  // fresh blank item is opened for creation.
  useEffect(() => {
    if (isNew) {
      setName('');
      setNameTh('');
      setPrice('');
      setCategory(categories[0]?.name ?? '');
      setExtraCategories([]);
      setAvailable(true);
      setDescription('');
      setDescriptionTh('');
      setImageUrl('');
      setStock('');
      setNotes('');
      setTags([]);
      setPromoMode('none');
      setPromoValue('');
      setOptions([]);
      return;
    }
    if (!item) return;
    setName(item.name);
    setNameTh(item.name_th ?? '');
    setPrice(String(item.price));
    setCategory(item.category);
    setExtraCategories(item.extra_categories ?? []);
    setAvailable(item.available);
    setDescription(item.description ?? '');
    setDescriptionTh(item.description_th ?? '');
    setImageUrl(item.image_url ?? '');
    setStock(item.stock != null ? String(item.stock) : '');
    setNotes(item.notes ?? '');
    setTags(item.tags ?? []);
    setPromoMode(item.promo_discount ? (item.promo_discount.type === 'percent' ? 'percent' : 'baht') : 'none');
    setPromoValue(item.promo_discount ? String(item.promo_discount.value) : '');
    setOptions((item.options as OptionGroupInput[]) ?? []);
  }, [item, isNew, categories]);

  if (!visible) return null;

  const toggleTag = (tag: string) => {
    setTags((current) => (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]));
  };

  const toggleExtraCategory = (categoryName: string) => {
    setExtraCategories((current) =>
      current.includes(categoryName) ? current.filter((c) => c !== categoryName) : [...current, categoryName]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const input: MenuItemInput = {
        name: name.trim(),
        name_th: nameTh.trim(),
        price: parseFloat(price) || 0,
        category,
        extra_categories: extraCategories,
        available,
        description: description.trim(),
        description_th: descriptionTh.trim(),
        image_url: imageUrl.trim(),
        options,
        stock: stock.trim() === '' ? null : parseInt(stock, 10) || 0,
        notes: notes.trim(),
        tags,
        promo_discount:
          promoMode === 'none' ? null : { type: promoMode, value: parseFloat(promoValue) || 0 },
      };
      await onSave(isNew ? null : item?.id ?? null, input);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!item || !onDelete) return;
    Alert.alert(t('menuManage.deleteConfirmTitle'), t('menuManage.deleteConfirmMessage', { name: item.name }), [
      { text: t('menuManage.cancel'), style: 'cancel' },
      {
        text: t('menuManage.delete'),
        style: 'destructive',
        onPress: () => onDelete(item.id),
      },
    ]);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{isNew ? t('menuManage.newItem') : t('menuManage.editTitle')}</Text>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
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

            <Text style={styles.label}>{t('menuManage.fieldCategory')}</Text>
            <View style={styles.chipRow}>
              {categories.map((c) => {
                const active = c.name === category;
                return (
                  <Pressable
                    key={c.id}
                    accessibilityRole="button"
                    onPress={() => {
                      setCategory(c.name);
                      setExtraCategories((current) => current.filter((n) => n !== c.name));
                    }}
                    style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.name}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>{t('menuManage.fieldExtraCategories')}</Text>
            <View style={styles.chipRow}>
              {categories
                .filter((c) => c.name !== category)
                .map((c) => {
                  const active = extraCategories.includes(c.name);
                  return (
                    <Pressable
                      key={c.id}
                      accessibilityRole="button"
                      onPress={() => toggleExtraCategory(c.name)}
                      style={[styles.chip, active && styles.chipActive]}>
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.name}</Text>
                    </Pressable>
                  );
                })}
            </View>

            <Text style={styles.label}>{t('menuManage.fieldDescription')}</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              style={[styles.input, styles.multilineInput]}
            />

            <Text style={styles.label}>{t('menuManage.fieldDescriptionTh')}</Text>
            <TextInput
              value={descriptionTh}
              onChangeText={setDescriptionTh}
              multiline
              numberOfLines={3}
              style={[styles.input, styles.multilineInput]}
            />

            <Text style={styles.label}>{t('menuManage.fieldImageUrl')}</Text>
            <TextInput
              value={imageUrl}
              onChangeText={setImageUrl}
              placeholder={t('menuManage.fieldImageUrlPlaceholder')}
              placeholderTextColor={PosColors.textSecondary}
              style={styles.input}
            />

            <Text style={styles.label}>{t('menuManage.fieldStock')}</Text>
            <TextInput
              value={stock}
              onChangeText={setStock}
              keyboardType="number-pad"
              placeholder={t('menuManage.fieldStockPlaceholder')}
              placeholderTextColor={PosColors.textSecondary}
              style={styles.input}
            />

            <Text style={styles.label}>{t('menuManage.fieldNotes')}</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              multiline
              numberOfLines={3}
              style={[styles.input, styles.multilineInput]}
            />

            <Text style={styles.label}>{t('menuManage.fieldTags')}</Text>
            <View style={styles.chipRow}>
              {TAG_OPTIONS.map((tag) => {
                const active = tags.includes(tag);
                return (
                  <Pressable
                    key={tag}
                    accessibilityRole="button"
                    onPress={() => toggleTag(tag)}
                    style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {t(`menuManage.tags.${tag}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>{t('menuManage.fieldPromo')}</Text>
            <View style={styles.chipRow}>
              {(['none', 'percent', 'baht'] as const).map((mode) => {
                const active = mode === promoMode;
                return (
                  <Pressable
                    key={mode}
                    accessibilityRole="button"
                    onPress={() => setPromoMode(mode)}
                    style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {t(`menuManage.promo${mode === 'none' ? 'None' : mode === 'percent' ? 'Percent' : 'Baht'}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {promoMode !== 'none' && (
              <TextInput
                value={promoValue}
                onChangeText={setPromoValue}
                keyboardType="decimal-pad"
                placeholder={t('menuManage.promoValuePlaceholder')}
                placeholderTextColor={PosColors.textSecondary}
                style={styles.input}
              />
            )}

            <Text style={styles.label}>{t('menuManage.fieldOptions')}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTemplatesModalVisible(true)}
              style={styles.templatesButton}>
              <Text style={styles.templatesButtonText}>{t('menuManage.manageTemplates')}</Text>
            </Pressable>
            <OptionGroupsEditor groups={options} onChange={setOptions} />
          </ScrollView>

          <View style={styles.buttonRow}>
            {!isNew && item && onDelete && (
              <Pressable
                accessibilityRole="button"
                onPress={handleDelete}
                disabled={saving}
                style={[styles.button, styles.deleteButton]}>
                <Text style={styles.deleteButtonText}>{t('menuManage.delete')}</Text>
              </Pressable>
            )}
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

      <OptionTemplatesModal
        visible={templatesModalVisible}
        currentOptions={options}
        onApply={(applied) => {
          setOptions(applied);
          setTemplatesModalVisible(false);
        }}
        onClose={() => setTemplatesModalVisible(false)}
      />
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
    width: 480,
    maxHeight: '90%',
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
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: 10,
    paddingBottom: 4,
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
  multilineInput: {
    height: 80,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    borderColor: PosColors.purple,
    backgroundColor: PosColors.purple,
  },
  chipText: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
  chipTextActive: {
    color: PosColors.text,
  },
  templatesButton: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  templatesButtonText: {
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '700',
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
  deleteButton: {
    borderWidth: 1,
    borderColor: '#EF4444',
    backgroundColor: 'transparent',
  },
  deleteButtonText: {
    color: '#EF4444',
    fontSize: 16,
    fontWeight: '800',
  },
});
