import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  ChartIcon,
  DessertIcon,
  DrinkIcon,
  FlameIcon,
  ForkKnifeIcon,
  GearIcon,
  GridIcon,
  MusicNoteIcon,
  NoodleBowlIcon,
  ReceiptIcon,
  RicePlateIcon,
  SaladBowlIcon,
} from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import { MenuCategory } from '@/data/menu';
import { setLanguage, SupportedLanguage } from '@/i18n';

// Pick a food icon per category: keyword match on the name first, otherwise
// rotate through the set so sibling categories still get distinct icons.
const KEYWORD_ICONS: [RegExp, typeof GridIcon][] = [
  [/จานเดียว|ข้าว|rice/i, RicePlateIcon],
  [/เส้น|ก๋วยเตี๋ยว|noodle/i, NoodleBowlIcon],
  [/ย่าง|ปิ้ง|grill|bbq/i, FlameIcon],
  [/ดื่ม|drink|กาแฟ|ชา|beverage/i, DrinkIcon],
  [/หวาน|dessert|เค้ก|ไอศ/i, DessertIcon],
  [/ตำ|ยำ|สลัด|salad/i, SaladBowlIcon],
];
const ICON_ROTATION = [ForkKnifeIcon, NoodleBowlIcon, SaladBowlIcon, FlameIcon, RicePlateIcon, DrinkIcon];

// The four everyday destinations, one tap from the rail — everything else
// (setup-type pages) stays in the settings modal. Labels reuse settings.pages.*.
const SHORTCUTS = [
  { href: '/reports', labelKey: 'settings.pages.reports', Icon: ChartIcon },
  { href: '/bills', labelKey: 'settings.pages.bills', Icon: ReceiptIcon },
  { href: '/kitchen', labelKey: 'settings.pages.kitchen', Icon: ForkKnifeIcon },
  { href: '/music', labelKey: 'settings.pages.music', Icon: MusicNoteIcon },
] as const;

function categoryIcon(name: string, index: number): typeof GridIcon {
  for (const [pattern, Icon] of KEYWORD_ICONS) {
    if (pattern.test(name)) return Icon;
  }
  return ICON_ROTATION[index % ICON_ROTATION.length];
}

type CategoryRailProps = {
  // Only needed in full (POS) mode — omitted/ignored in minimal mode.
  categories?: MenuCategory[];
  active?: string;
  onSelect?: (id: string) => void;
  onSettingsPress: () => void;
  onHomePress: () => void;
  // Dashboard gets a bare rail (home button only) — the shortcuts and
  // category browser are POS-screen-specific and would just duplicate
  // Dashboard's own tiles if shown there too.
  minimal?: boolean;
};

export function CategoryRail({
  categories = [],
  active,
  onSelect,
  onSettingsPress,
  onHomePress,
  minimal = false,
}: CategoryRailProps) {
  const { t, i18n } = useTranslation();
  const currentLanguage = i18n.language as SupportedLanguage;

  return (
    <View style={styles.rail}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('dashboard.title')}
        onPress={onHomePress}
        style={styles.brandMark}>
        <Image
          source={require('@/assets/images/brand-mark.png')}
          style={styles.brandMarkImage}
          contentFit="contain"
        />
      </Pressable>

      {!minimal && (
        <>
          {/* Nav shortcuts sit above the menu-category browser — these are the
              everyday destinations (reports, bills, kitchen, music), the category
              list below is a menu-filtering tool, lower priority by comparison. */}
          <View style={styles.shortcutGrid}>
            {SHORTCUTS.map(({ href, labelKey, Icon }) => (
              <Pressable
                key={href}
                accessibilityRole="button"
                accessibilityLabel={t(labelKey)}
                onPress={() => router.push(href)}
                style={styles.shortcutButton}>
                <Icon size={18} color={PosColors.textSecondary} />
                <Text style={styles.shortcutLabel} numberOfLines={1}>
                  {t(labelKey)}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* A real menu can have more categories than fit on screen — scroll
              this list internally instead of letting it overflow into (and
              cover) the language toggle/settings gear pinned below it. */}
          <ScrollView
            style={styles.categoryList}
            contentContainerStyle={styles.categoryListContent}
            showsVerticalScrollIndicator={false}>
            {categories.map((category, index) => {
              const isActive = category.id === active;
              const color = isActive ? PosColors.text : PosColors.textSecondary;
              // 'all' keeps the grid glyph; real categories get food icons.
              const Icon = category.id === 'all' ? GridIcon : categoryIcon(category.name, index);

              return (
                <Pressable
                  key={category.id}
                  accessibilityRole="button"
                  accessibilityLabel={t('accessibility.categoryButton', { label: category.name })}
                  onPress={() => onSelect?.(category.id)}
                  style={styles.categoryButton}>
                  <View style={[styles.iconWrap, isActive && styles.iconWrapActive]}>
                    <Icon size={26} color={color} />
                  </View>
                  <Text style={[styles.label, { color }]} numberOfLines={1}>
                    {category.name.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}

      {minimal && <View style={styles.categoryList} />}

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
    width: '100%',
  },
  categoryListContent: {
    gap: 20,
    alignItems: 'center',
    paddingBottom: 8,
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
    borderWidth: 1.5,
    borderColor: PosColors.border,
  },
  iconWrapActive: {
    backgroundColor: 'rgba(99,102,241,0.15)',
    borderColor: PosColors.purple,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  shortcutGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 92,
    gap: 4,
    justifyContent: 'center',
    marginBottom: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: PosColors.border,
  },
  shortcutButton: {
    width: 44,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 6,
    borderRadius: 10,
  },
  shortcutLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: PosColors.textSecondary,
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
