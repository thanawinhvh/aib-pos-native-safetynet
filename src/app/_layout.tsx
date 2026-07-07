import { DarkTheme, DefaultTheme, Slot, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { GlobalPlayer } from '@/components/pos/global-player';
import { loadStoredStaffSession } from '@/data/auth';
import { loadStoredCustomerSessionNotes } from '@/data/customer-session';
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
    loadStoredCustomerSessionNotes();
  }, []);

  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <Slot />
      {/* After <Slot /> so it paints above every routed screen; its zIndex
          (900) stays under the splash overlay's 1000. */}
      <GlobalPlayer />
    </ThemeProvider>
  );
}
