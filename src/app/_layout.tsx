import { DarkTheme, DefaultTheme, Slot, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { loadStoredStaffSession } from '@/data/auth';
import { loadStoredMuseGenSession } from '@/data/music';
import { loadStoredCurrency, loadStoredTaxSettings } from '@/data/settings';
import { loadStoredLanguage } from '@/i18n';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    loadStoredLanguage();
    loadStoredCurrency();
    loadStoredTaxSettings();
    loadStoredStaffSession();
    loadStoredMuseGenSession();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <Slot />
    </ThemeProvider>
  );
}
