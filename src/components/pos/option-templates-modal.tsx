import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { OptionGroupsEditor } from '@/components/pos/option-groups-editor';
import { PosColors } from '@/constants/theme';
import {
  createOptionTemplate,
  deleteOptionTemplate,
  listOptionTemplates,
  mergeOptionTemplate,
  OptionGroupInput,
  OptionTemplate,
  updateOptionTemplate,
} from '@/data/menu';

type OptionTemplatesModalProps = {
  visible: boolean;
  currentOptions: OptionGroupInput[];
  onApply: (options: OptionGroupInput[]) => void;
  onClose: () => void;
};

export function OptionTemplatesModal({ visible, currentOptions, onApply, onClose }: OptionTemplatesModalProps) {
  const { t } = useTranslation();
  const [templates, setTemplates] = useState<OptionTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, OptionGroupInput[]>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(false);
      try {
        const data = await listOptionTemplates();
        if (cancelled) return;
        setTemplates(data);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [visible, reloadToken]);

  useEffect(() => {
    if (!visible) {
      setExpandedId(null);
      setDrafts({});
      setNewName('');
    }
  }, [visible]);

  const refresh = () => setReloadToken((n) => n + 1);

  const toggleExpand = (template: OptionTemplate) => {
    setExpandedId((current) => {
      const next = current === template.id ? null : template.id;
      if (next && !(template.id in drafts)) {
        setDrafts((d) => ({ ...d, [template.id]: template.options }));
      }
      return next;
    });
  };

  const handleApply = async (template: OptionTemplate) => {
    try {
      const result = await mergeOptionTemplate(template.id, currentOptions);
      onApply(result.options);
      onClose();
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    }
  };

  const handleDelete = (template: OptionTemplate) => {
    Alert.alert(
      t('optionTemplates.deleteConfirmTitle'),
      t('optionTemplates.deleteConfirmMessage', { name: template.name }),
      [
        { text: t('menuManage.cancel'), style: 'cancel' },
        {
          text: t('optionTemplates.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteOptionTemplate(template.id);
              refresh();
            } catch (e) {
              Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
            }
          },
        },
      ]
    );
  };

  const handleSaveChanges = async (template: OptionTemplate) => {
    const edited = drafts[template.id];
    if (!edited) return;
    setSavingId(template.id);
    try {
      await updateOptionTemplate(template.id, template.name, edited);
      refresh();
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveNew = async () => {
    const trimmed = newName.trim();
    if (!trimmed || currentOptions.length === 0) return;
    setCreating(true);
    try {
      await createOptionTemplate(trimmed, currentOptions);
      setNewName('');
      refresh();
    } catch (e) {
      Alert.alert(t('alerts.errorTitle'), e instanceof Error ? e.message : String(e));
    } finally {
      setCreating(false);
    }
  };

  const saveNewDisabled = creating || !newName.trim() || currentOptions.length === 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('optionTemplates.title')}</Text>

          <ScrollView style={styles.listScroll} contentContainerStyle={styles.listContent}>
            {loading ? (
              <Text style={styles.messageText}>{t('optionTemplates.loading')}</Text>
            ) : error ? (
              <View style={styles.messageBlock}>
                <Text style={styles.messageText}>{t('optionTemplates.loadError')}</Text>
                <Pressable accessibilityRole="button" onPress={refresh} style={styles.retryButton}>
                  <Text style={styles.retryButtonText}>{t('optionTemplates.retry')}</Text>
                </Pressable>
              </View>
            ) : templates.length === 0 ? (
              <Text style={styles.messageText}>{t('optionTemplates.empty')}</Text>
            ) : (
              templates.map((template) => {
                const expanded = expandedId === template.id;
                return (
                  <View key={template.id} style={styles.templateCard}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => toggleExpand(template)}
                      style={styles.templateHeaderRow}>
                      <View style={styles.templateHeaderText}>
                        <Text style={styles.templateName}>{template.name}</Text>
                        <Text style={styles.templateCount}>
                          {t('optionTemplates.groupCount', { count: template.options.length })}
                        </Text>
                      </View>
                      <Text style={styles.chevron}>{expanded ? '▲' : '▼'}</Text>
                    </Pressable>

                    <View style={styles.templateButtonRow}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleApply(template)}
                        style={[styles.smallButton, styles.applyButton]}>
                        <Text style={styles.applyButtonText}>{t('optionTemplates.apply')}</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleDelete(template)}
                        style={[styles.smallButton, styles.deleteButton]}>
                        <Text style={styles.deleteButtonText}>{t('optionTemplates.delete')}</Text>
                      </Pressable>
                    </View>

                    {expanded && (
                      <View style={styles.editorBlock}>
                        <OptionGroupsEditor
                          groups={drafts[template.id] ?? template.options}
                          onChange={(next) => setDrafts((d) => ({ ...d, [template.id]: next }))}
                        />
                        <Pressable
                          accessibilityRole="button"
                          disabled={savingId === template.id}
                          onPress={() => handleSaveChanges(template)}
                          style={[styles.saveChangesButton, savingId === template.id && styles.buttonDisabled]}>
                          <Text style={styles.saveChangesButtonText}>
                            {savingId === template.id ? t('menuManage.saving') : t('optionTemplates.saveChanges')}
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                );
              })
            )}

            <View style={styles.newTemplateBlock}>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder={t('optionTemplates.newTemplateNamePlaceholder')}
                placeholderTextColor={PosColors.textSecondary}
                style={styles.newTemplateInput}
              />
              <Pressable
                accessibilityRole="button"
                disabled={saveNewDisabled}
                onPress={handleSaveNew}
                style={[styles.saveNewButton, saveNewDisabled && styles.buttonDisabled]}>
                <Text style={styles.saveNewButtonText}>{t('optionTemplates.saveNew')}</Text>
              </Pressable>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.doneButton}>
              <Text style={styles.doneButtonText}>{t('optionTemplates.done')}</Text>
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
    width: 480,
    maxHeight: 620,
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
  listScroll: {
    flexGrow: 0,
  },
  listContent: {
    gap: 14,
    paddingBottom: 4,
  },
  messageBlock: {
    gap: 10,
    alignItems: 'flex-start',
  },
  messageText: {
    color: PosColors.textSecondary,
    fontSize: 15,
    fontWeight: '600',
  },
  retryButton: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  templateCard: {
    gap: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 14,
    padding: 12,
    backgroundColor: PosColors.surfaceElevated,
  },
  templateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  templateHeaderText: {
    flex: 1,
    gap: 2,
  },
  templateName: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  templateCount: {
    color: PosColors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  chevron: {
    color: PosColors.textSecondary,
    fontSize: 12,
  },
  templateButtonRow: {
    flexDirection: 'row',
    gap: 8,
  },
  smallButton: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyButton: {
    backgroundColor: PosColors.purple,
  },
  applyButtonText: {
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '800',
  },
  deleteButton: {
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surface,
  },
  deleteButtonText: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '800',
  },
  editorBlock: {
    gap: 10,
    marginTop: 4,
  },
  saveChangesButton: {
    height: 44,
    borderRadius: 12,
    backgroundColor: PosColors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveChangesButtonText: {
    color: PosColors.background,
    fontSize: 14,
    fontWeight: '800',
  },
  newTemplateBlock: {
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: PosColors.border,
    paddingTop: 14,
    marginTop: 4,
  },
  newTemplateInput: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    paddingHorizontal: 14,
    color: PosColors.text,
    fontSize: 15,
  },
  saveNewButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: PosColors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveNewButtonText: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: PosColors.border,
    paddingTop: 16,
    marginTop: 12,
  },
  doneButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButtonText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
});
