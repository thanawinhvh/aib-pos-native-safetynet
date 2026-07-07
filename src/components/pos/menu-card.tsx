import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { resolveApiUrl } from '@/api/client';
import { PencilIcon } from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import { MenuItem } from '@/data/menu';
import { useMoney } from '@/data/settings';
import { SupportedLanguage } from '@/i18n';

type MenuCardProps = {
  item: MenuItem;
  onAdd: (item: MenuItem) => void;
  onEditPrice?: (item: MenuItem) => void;
};

export function MenuCard({ item, onAdd, onEditPrice = () => {} }: MenuCardProps) {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const currentLanguage = i18n.language as SupportedLanguage;
  const name = currentLanguage === 'th' ? item.name_th || item.name : item.name;
  const description =
    currentLanguage === 'th' ? item.description_th || item.description : item.description;
  // ponytail: no "chef's pick" concept in the backend yet — reuse the
  // "featured" tag as the closest equivalent. Guard: menus cached by an older
  // app version (data/menu.ts offline cache) predate the tags field entirely.
  const isFeatured = (item.tags ?? []).includes('featured');

  return (
    <View style={styles.card}>
      {/* Background: photo fills the whole card, or a flat fallback if none. */}
      {item.image_url ? (
        <Image
          source={{ uri: resolveApiUrl(item.image_url) }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.imageFallback]} />
      )}

      <View style={[StyleSheet.absoluteFill, styles.scrim]} pointerEvents="none" />

      {isFeatured && (
        <View style={styles.chefPickPill}>
          <Text style={styles.chefPickText}>{t('menu.chefsPick')}</Text>
        </View>
      )}

      {/* Full-card tap target for "add" — rendered first so the price/edit
          buttons below sit visually and functionally on top of it (siblings,
          not nested, so this stays clear of the nested-<button> web bug). */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('accessibility.addToOrder', { name })}
        onPress={() => onAdd(item)}
        style={({ pressed }) => [StyleSheet.absoluteFill, pressed && styles.pressed]}>
        <View style={styles.textOverlay}>
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          {description ? (
            <Text style={styles.description} numberOfLines={1}>
              {description}
            </Text>
          ) : null}
        </View>
      </Pressable>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.addToOrder', { name })}
          onPress={() => onAdd(item)}
          style={({ pressed }) => [styles.priceButton, pressed && styles.pressed]}>
          <Text style={styles.price}>{money(item.price)}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.editPrice', { name })}
          onPress={() => onEditPrice(item)}
          style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
          <PencilIcon size={14} color={PosColors.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    // Fill the row: 3 flexible cards per row (grid gap comes from the list).
    // maxWidth keeps a short last row from stretching one card across the screen.
    flex: 1,
    maxWidth: '32.5%',
    aspectRatio: 0.92,
    borderRadius: 16,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    overflow: 'hidden',
  },
  imageFallback: {
    backgroundColor: PosColors.surfaceElevated,
  },
  scrim: {
    // ponytail: matches the gradient technique already used in
    // animated-icon.tsx — no gradient library needed.
    experimental_backgroundImage:
      'linear-gradient(to bottom, transparent 0%, rgba(6,8,16,0.55) 45%, rgba(6,8,16,0.92) 100%)',
  },
  pressed: {
    opacity: 0.7,
  },
  chefPickPill: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: PosColors.chefPickBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chefPickText: {
    color: PosColors.chefPickText,
    fontSize: 11,
    fontWeight: '700',
  },
  textOverlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 54,
    gap: 2,
  },
  name: {
    color: PosColors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  description: {
    color: PosColors.textSecondary,
    fontSize: 15,
    lineHeight: 20,
  },
  footer: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priceButton: {
    flex: 1,
  },
  price: {
    color: PosColors.green,
    fontSize: 24,
    fontWeight: '700',
  },
  editButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
