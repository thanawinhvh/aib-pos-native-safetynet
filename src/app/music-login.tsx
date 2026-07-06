import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Path, Svg } from 'react-native-svg';

import { PosColors } from '@/constants/theme';
import { museGenLogin, MUSEGEN_SIGNUP_URL, startMuseGenRedirectLogin } from '@/data/music';

function BackIcon({ size = 22, color = PosColors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M15 5L8 12L15 19" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export default function MusicLoginScreen() {
  const { t } = useTranslation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) return;
    setBusy(true);
    try {
      await museGenLogin(username.trim(), password.trim());
      router.replace('/music');
    } catch {
      Alert.alert(t('musicLogin.errorTitle'), t('musicLogin.errorMessage'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
          <BackIcon />
        </Pressable>
        <Text style={styles.headerTitle}>{t('musicLogin.title')}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.subtitle}>{t('musicLogin.subtitle')}</Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => Linking.openURL(startMuseGenRedirectLogin())}
          style={styles.museGenButton}>
          <Text style={styles.museGenButtonText}>{t('musicLogin.loginWithMuseGen')}</Text>
        </Pressable>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>{t('musicLogin.orDivider')}</Text>
          <View style={styles.dividerLine} />
        </View>

        <Text style={styles.label}>{t('musicLogin.username')}</Text>
        <TextInput
          style={styles.input}
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={t('musicLogin.usernamePlaceholder')}
          placeholderTextColor={PosColors.textMuted}
        />

        <Text style={styles.label}>{t('musicLogin.password')}</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="••••••••"
          placeholderTextColor={PosColors.textMuted}
          onSubmitEditing={handleLogin}
        />

        <Pressable
          accessibilityRole="button"
          disabled={busy || !username.trim() || !password.trim()}
          onPress={handleLogin}
          style={[
            styles.loginButton,
            (busy || !username.trim() || !password.trim()) && styles.loginButtonDisabled,
          ]}>
          <Text style={styles.loginButtonText}>
            {busy ? t('musicLogin.loggingIn') : t('musicLogin.login')}
          </Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => Linking.openURL(MUSEGEN_SIGNUP_URL)} style={styles.signupLink}>
          <Text style={styles.signupLinkText}>{t('musicLogin.signupPrompt')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: PosColors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 16,
  },
  backButton: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: PosColors.surface,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { color: PosColors.text, fontSize: 28, fontWeight: '800' },
  card: {
    margin: 24,
    padding: 24,
    backgroundColor: PosColors.surface,
    borderWidth: 1,
    borderColor: PosColors.border,
    borderRadius: 20,
    gap: 12,
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
  },
  subtitle: { color: PosColors.textSecondary, fontSize: 14, marginBottom: 8 },
  museGenButton: {
    height: 52, borderRadius: 14,
    backgroundColor: PosColors.surfaceElevated, borderWidth: 1, borderColor: PosColors.purple,
    alignItems: 'center', justifyContent: 'center',
  },
  museGenButtonText: { color: PosColors.text, fontSize: 15, fontWeight: '800' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 4 },
  dividerLine: { flex: 1, height: 1, backgroundColor: PosColors.border },
  dividerText: { color: PosColors.textMuted, fontSize: 12, fontWeight: '700' },
  label: { color: PosColors.textSecondary, fontSize: 13, fontWeight: '700' },
  input: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PosColors.border,
    backgroundColor: PosColors.surfaceElevated,
    paddingHorizontal: 16,
    color: PosColors.text,
    fontSize: 16,
  },
  loginButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: PosColors.purple,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  loginButtonDisabled: { opacity: 0.45 },
  loginButtonText: { color: PosColors.text, fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
  signupLink: { alignItems: 'center', justifyContent: 'center', height: 40, marginTop: 4 },
  signupLinkText: { color: PosColors.textSecondary, fontSize: 13, fontWeight: '600' },
});
