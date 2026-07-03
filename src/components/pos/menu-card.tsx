import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { resolveApiUrl } from '@/api/client';
import { PencilIcon } from '@/components/pos/icons';
import { PosColors } from '@/constants/theme';
import { MenuItem } from '@/data/menu';
import { SupportedLanguage } from '@/i18n';

type MenuCardProps = {
  item: MenuItem;
  onAdd: (item: MenuItem) => void;
  onEditPrice?: (item: MenuItem) => void;
};

export function MenuCard({ item, onAdd, onEditPrice = () => {} }: MenuCardProps) {
  const { t, i18n } = useTranslation();
  const currentLanguage = i18n.language as SupportedLanguage;
  const name = currentLanguage === 'th' ? item.name_th || item.name : item.name;
  const description =
    currentLanguage === 'th' ? item.description_th || item.description : item.description;
  // ponytail: no "chef's pick" concept in the backend yet — reuse the
  // "featured" tag as the closest equivalent.
  const isFeatured = item.tags.includes('featured');

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('accessibility.addToOrder', { name })}
        onPress={() => onAdd(item)}
        style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}>
        <View style={styles.imageArea}>
          {item.image_url ? (
            <Image
              source={{ uri: resolveApiUrl(item.image_url) }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
          ) : null}
          {isFeatured && (
            <View style={styles.chefPickPill}>
              <Text style={styles.chefPickText}>{t('menu.chefsPick')}</Text>
            </View>
          )}
        </View>

        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          <Text style={styles.description} numberOfLines={2}>
            {description}
          </Text>
        </View>
      </Pressable>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.addToOrder', { name })}
          onPress={() => onAdd(item)}
          style={({ pressed }) => [styles.priceButton, pressed && styles.pressed]}>
          <Text style={styles.price}>${item.price.toFixed(2)}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('accessibility.editPrice', { name })}
          onPress={() => onEditPrice(item)}
          style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
          <PencilIcon size={14} color={PosColors.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
}

const CARD_WIDTH = 220;

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    borderRadius: 16,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    overflow: 'hidden',
  },
  pressable: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },
  imageArea: {
    height: 110,
    backgroundColor: PosColors.surfaceElevated,
    justifyContent: 'flex-start',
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
  body: {
    padding: 12,
    gap: 4,
  },
  name: {
    color: PosColors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  description: {
    color: PosColors.textSecondary,
    fontSize: 12,
    lineHeight: 16,
    minHeight: 32,
  },
  footer: {
    paddingHorizontal: 12,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priceButton: {
    flex: 1,
  },
  price: {
    color: PosColors.green,
    fontSize: 16,
    fontWeight: '700',
  },
  editButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
