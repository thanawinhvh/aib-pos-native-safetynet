import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { GearIcon, GridIcon } from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import { MenuCategory } from '@/data/menu';
import { setLanguage, SupportedLanguage } from '@/i18n';

type CategoryRailProps = {
  categories: MenuCategory[];
  active: string;
  onSelect: (id: string) => void;
  onSettingsPress: () => void;
};

export function CategoryRail({ categories, active, onSelect, onSettingsPress }: CategoryRailProps) {
  const { t, i18n } = useTranslation();
  const currentLanguage = i18n.language as SupportedLanguage;

  return (
    <View style={styles.rail}>
      <View style={styles.brandMark}>
        <Image
          source={require('@/assets/images/brand-mark.png')}
          style={styles.brandMarkImage}
          contentFit="contain"
        />
      </View>

      <View style={styles.categoryList}>
        {categories.map((category) => {
          const isActive = category.id === active;
          const color = isActive ? PosColors.text : PosColors.textSecondary;

          return (
            <Pressable
              key={category.id}
              accessibilityRole="button"
              accessibilityLabel={t('accessibility.categoryButton', { label: category.name })}
              onPress={() => onSelect(category.id)}
              style={styles.categoryButton}>
              <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
                <GridIcon size={20} color={color} />
              </View>
              <Text style={[styles.label, { color }]} numberOfLines={1}>
                {category.name.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.languageToggle}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.languageEnglish')}
          onPress={() => setLanguage('en')}
          style={[
            styles.languageButton,
            styles.languageButtonLeft,
            currentLanguage === 'en' && styles.languageButtonActive,
          ]}>
          <Text
            style={[
              styles.languageButtonText,
              currentLanguage === 'en' && styles.languageButtonTextActive,
            ]}>
            EN
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.languageThai')}
          onPress={() => setLanguage('th')}
          style={[
            styles.languageButton,
            styles.languageButtonRight,
            currentLanguage === 'th' && styles.languageButtonActive,
          ]}>
          <Text
            style={[
              styles.languageButtonText,
              currentLanguage === 'th' && styles.languageButtonTextActive,
            ]}>
            TH
          </Text>
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('accessibility.settings')}
        onPress={onSettingsPress}
        style={styles.settingsButton}>
        <GearIcon size={20} color={PosColors.textSecondary} />
      </Pressable>
    </View>
  );
}

const RAIL_WIDTH = 104;

const styles = StyleSheet.create({
  rail: {
    width: RAIL_WIDTH,
    backgroundColor: PosColors.rail,
    alignItems: 'center',
    paddingVertical: 20,
    borderRightWidth: 1,
    borderRightColor: PosColors.border,
  },
  brandMark: {
    width: 92,
    height: 92,
    borderRadius: 18,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  brandMarkImage: {
    width: 76,
    height: 76,
  },
  categoryList: {
    flex: 1,
    gap: 20,
    alignItems: 'center',
  },
  categoryButton: {
    alignItems: 'center',
    gap: 6,
    width: RAIL_WIDTH - 16,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  iconWrapActive: {
    backgroundColor: PosColors.purple,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  languageToggle: {
    flexDirection: 'row',
    borderRadius: 10,
    overflow: 'hidden',
    marginTop: 12,
    backgroundColor: PosColors.surfaceElevated,
  },
  languageButton: {
    width: 42,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  languageButtonLeft: {
    borderTopLeftRadius: 10,
    borderBottomLeftRadius: 10,
  },
  languageButtonRight: {
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
  },
  languageButtonActive: {
    backgroundColor: PosColors.purple,
  },
  languageButtonText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.3,
    color: PosColors.textSecondary,
  },
  languageButtonTextActive: {
    color: PosColors.text,
  },
  settingsButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
});
