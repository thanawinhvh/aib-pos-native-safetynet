import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { ChartIcon, DrinkIcon, ForkKnifeIcon, GridIcon, MusicNoteIcon, PeopleIcon, QrCodeIcon, ReceiptIcon, SlidersIcon, TruckIcon } from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import {
  CurrencySymbol,
  setCurrency,
  setTaxInclusive,
  setTaxRatePercent,
  setTaxVisible,
  useCurrency,
  useTaxInclusive,
  useTaxRatePercent,
  useTaxVisible,
} from '@/data/settings';

type SettingsModalProps = {
  visible: boolean;
  onClose: () => void;
  onCloseShift: () => void;
};

const CURRENCIES: CurrencySymbol[] = ['฿', '$'];

const PAGES = [
  { href: '/bills', labelKey: 'settings.pages.bills', Icon: ReceiptIcon },
  { href: '/kitchen', labelKey: 'settings.pages.kitchen', Icon: ForkKnifeIcon },
  { href: '/menu-manage', labelKey: 'settings.pages.menuManage', Icon: GridIcon },
  { href: '/reports', labelKey: 'settings.pages.reports', Icon: ChartIcon },
  { href: '/category-manage', labelKey: 'settings.pages.categoryManage', Icon: SlidersIcon },
  { href: '/bar-monitor', labelKey: 'settings.pages.barMonitor', Icon: DrinkIcon },
  { href: '/customer-display', labelKey: 'settings.pages.customerDisplay', Icon: PeopleIcon },
  { href: '/qr-menu', labelKey: 'settings.pages.qrMenu', Icon: QrCodeIcon },
  { href: '/kiosk', labelKey: 'settings.pages.kiosk', Icon: ForkKnifeIcon },
  { href: '/table-manage', labelKey: 'settings.pages.tableManage', Icon: GridIcon },
  { href: '/member-manage', labelKey: 'settings.pages.memberManage', Icon: PeopleIcon },
  { href: '/bookings', labelKey: 'settings.pages.bookings', Icon: PeopleIcon },
  { href: '/stock', labelKey: 'settings.pages.stock', Icon: GridIcon },
  { href: '/staff-login', labelKey: 'settings.pages.staffManage', Icon: PeopleIcon },
  { href: '/buffet-manage', labelKey: 'settings.pages.buffetManage', Icon: ForkKnifeIcon },
  { href: '/delivery', labelKey: 'settings.pages.delivery', Icon: TruckIcon },
  { href: '/music', labelKey: 'settings.pages.music', Icon: MusicNoteIcon },
] as const;

export function SettingsModal({ visible, onClose, onCloseShift }: SettingsModalProps) {
  const { t } = useTranslation();
  const currency = useCurrency();
  const taxRatePercent = useTaxRatePercent();
  const taxInclusive = useTaxInclusive();
  const taxVisible = useTaxVisible();
  const [taxRateDraft, setTaxRateDraft] = useState(String(taxRatePercent));

  // Keeps the input in sync when the persisted rate finishes loading from
  // AsyncStorage after this component already mounted with the default.
  useEffect(() => {
    setTaxRateDraft(String(taxRatePercent));
  }, [taxRatePercent]);

  const commitTaxRate = () => {
    const parsed = parseFloat(taxRateDraft);
    if (Number.isFinite(parsed) && parsed >= 0) {
      setTaxRatePercent(parsed);
    } else {
      setTaxRateDraft(String(taxRatePercent));
    }
  };

  const goTo = (href: (typeof PAGES)[number]['href']) => {
    onClose();
    router.push(href);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('settings.title')}</Text>

          <Text style={styles.sectionLabel}>{t('settings.currency')}</Text>
          <View style={styles.currencyRow}>
            {CURRENCIES.map((symbol) => {
              const active = symbol === currency;
              return (
                <Pressable
                  key={symbol}
                  accessibilityRole="button"
                  onPress={() => setCurrency(symbol)}
                  style={[styles.currencyButton, active && styles.currencyButtonActive]}>
                  <Text style={[styles.currencySymbol, active && styles.currencySymbolActive]}>
                    {symbol}
                  </Text>
                  <Text style={[styles.currencyName, active && styles.currencyNameActive]}>
                    {t(`settings.currencyName.${symbol === '฿' ? 'thb' : 'usd'}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.sectionLabel}>{t('settings.tax')}</Text>
          <View style={styles.taxRateRow}>
            <TextInput
              value={taxRateDraft}
              onChangeText={setTaxRateDraft}
              onBlur={commitTaxRate}
              onSubmitEditing={commitTaxRate}
              keyboardType="numeric"
              style={styles.taxRateInput}
            />
            <Text style={styles.taxRateSuffix}>%</Text>
          </View>
          <View style={styles.currencyRow}>
            {([false, true] as const).map((inclusive) => {
              const active = inclusive === taxInclusive;
              return (
                <Pressable
                  key={String(inclusive)}
                  accessibilityRole="button"
                  onPress={() => setTaxInclusive(inclusive)}
                  style={[styles.currencyButton, active && styles.currencyButtonActive]}>
                  <Text style={[styles.taxModeText, active && styles.currencyNameActive]}>
                    {t(`settings.taxMode.${inclusive ? 'inclusive' : 'exclusive'}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.taxVisibleRow}>
            <Text style={styles.taxVisibleLabel}>{t('settings.showTax')}</Text>
            <Switch value={taxVisible} onValueChange={setTaxVisible} />
          </View>

          <Text style={styles.sectionLabel}>{t('settings.pagesLabel')}</Text>
          <View style={styles.pagesGrid}>
            {PAGES.map(({ href, labelKey, Icon }) => (
              <Pressable
                key={href}
                accessibilityRole="button"
                onPress={() => goTo(href)}
                style={styles.pageButton}>
                <Icon size={20} color={PosColors.textSecondary} />
                <Text style={styles.pageButtonText}>{t(labelKey)}</Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={onCloseShift}
            style={styles.closeShiftButton}>
            <Text style={styles.closeShiftButtonText}>{t('shift.closeTitle')}</Text>
          </Pressable>

          <Pressable accessibilityRole="button" onPress={onClose} style={styles.doneButton}>
            <Text style={styles.doneButtonText}>{t('settings.done')}</Text>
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
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 4,
  },
  sectionLabel: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  currencyRow: {
    flexDirection: 'row',
    gap: 10,
  },
  currencyButton: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PosColors.border,
    alignItems: 'center',
    paddingVertical: 14,
    gap: 2,
  },
  currencyButtonActive: {
    borderColor: PosColors.purple,
    backgroundColor: PosColors.surfaceElevated,
  },
  currencySymbol: {
    color: PosColors.textSecondary,
    fontSize: 26,
    fontWeight: '800',
  },
  currencySymbolActive: {
    color: PosColors.text,
  },
  currencyName: {
    color: PosColors.textSecondary,
    fontSize: 13,
  },
  currencyNameActive: {
    color: PosColors.text,
  },
  taxRateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  taxRateInput: {
    flex: 1,
    color: PosColors.text,
    fontSize: 18,
    fontWeight: '700',
    backgroundColor: PosColors.surfaceElevated,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
  },
  taxRateSuffix: {
    color: PosColors.textSecondary,
    fontSize: 18,
    fontWeight: '700',
  },
  taxModeText: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
  taxVisibleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
  },
  taxVisibleLabel: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  pagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  pageButton: {
    flexBasis: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
  },
  pageButtonText: {
    color: PosColors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  closeShiftButton: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  closeShiftButtonText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '800',
  },
  doneButton: {
    height: 48,
    borderRadius: 14,
    backgroundColor: PosColors.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButtonText: {
    color: PosColors.text,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
