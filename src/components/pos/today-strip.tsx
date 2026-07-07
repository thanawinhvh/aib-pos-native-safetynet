import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { apiGet } from '@/api/client';
import { PosColors } from '@/constants/theme';
import { useMoney } from '@/data/settings';

// Same endpoint reports.tsx uses — total_paid is already in baht.
type TodaySummary = { total_paid: number; open_bills: number };

type TodayStripProps = {
  // Bump to force a refresh (payment / send-to-kitchen just changed the numbers).
  refreshKey: number;
  onCloseShift: () => void;
};

export function TodayStrip({ refreshKey, onCloseShift }: TodayStripProps) {
  const { t } = useTranslation();
  const money = useMoney();
  const [summary, setSummary] = useState<TodaySummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      apiGet<TodaySummary>('/api/reports/summary')
        .then((s) => {
          if (!cancelled) setSummary(s);
        })
        // Offline: keep the last numbers on screen instead of flashing an error —
        // the strip is advisory, it must never block the POS itself.
        .catch(() => {});
    load();
    const id = setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [refreshKey]);

  return (
    <View style={styles.strip}>
      <Text style={styles.stat}>
        {t('todayStrip.today')}{' '}
        <Text style={styles.statValue}>{summary ? money(summary.total_paid) : '—'}</Text>
      </Text>
      <View style={styles.divider} />
      <Text style={styles.stat}>
        {t('todayStrip.openTickets')}{' '}
        <Text style={styles.statValue}>{summary ? String(summary.open_bills) : '—'}</Text>
      </Text>
      <View style={styles.spacer} />
      <Pressable
        accessibilityRole="button"
        onPress={onCloseShift}
        style={styles.closeShiftButton}>
        <Text style={styles.closeShiftText}>{t('shift.closeButton')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 24,
    paddingVertical: 10,
    backgroundColor: PosColors.surface,
    borderBottomWidth: 1,
    borderBottomColor: PosColors.border,
  },
  stat: {
    color: PosColors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  statValue: {
    color: PosColors.text,
    fontWeight: '800',
  },
  divider: {
    width: 1,
    height: 16,
    backgroundColor: PosColors.border,
  },
  spacer: {
    flex: 1,
  },
  closeShiftButton: {
    paddingHorizontal: 16,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeShiftText: {
    color: PosColors.text,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
