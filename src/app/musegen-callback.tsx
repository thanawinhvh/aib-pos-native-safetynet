import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PosColors } from '@/constants/theme';
import { completeMuseGenRedirectLogin } from '@/data/music';

// Landing page for aibposnative://musegen-callback — MuseGen's own login
// page (opened via Linking.openURL in music-login.tsx) redirects here once
// the customer signs in there, never inside this app's own UI.
export default function MuseGenCallbackScreen() {
  const { t } = useTranslation();
  const { code, state } = useLocalSearchParams<{ code?: string; state?: string }>();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!code || !state) {
      setError(t('musicLogin.errorMessage'));
      return;
    }
    completeMuseGenRedirectLogin(code, state)
      .then(() => router.replace('/music'))
      .catch((err) => setError(err instanceof Error ? err.message : t('musicLogin.errorMessage')));
  }, [code, state, t]);

  return (
    <View style={styles.screen}>
      {error ? (
        <>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.replace('/music-login')} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>{t('musicLogin.login')}</Text>
          </Pressable>
        </>
      ) : (
        <Text style={styles.statusText}>{t('musicLogin.loggingIn')}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PosColors.background, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  statusText: { color: PosColors.textSecondary, fontSize: 16 },
  errorText: { color: '#F87171', fontSize: 15, textAlign: 'center' },
  retryButton: { backgroundColor: PosColors.purple, borderRadius: 999, paddingHorizontal: 24, paddingVertical: 12 },
  retryButtonText: { color: PosColors.text, fontSize: 15, fontWeight: '800' },
});
