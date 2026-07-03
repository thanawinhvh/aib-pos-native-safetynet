import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from '@/i18n/locales/en.json';
import th from '@/i18n/locales/th.json';

export const STORED_LANGUAGE_KEY = 'pos-language';

export type SupportedLanguage = 'en' | 'th';

const SUPPORTED_LANGUAGES: SupportedLanguage[] = ['en', 'th'];

function isSupportedLanguage(value: string | null | undefined): value is SupportedLanguage {
  return value === 'en' || value === 'th';
}

function detectInitialLanguage(): SupportedLanguage {
  const deviceLanguageCode = Localization.getLocales()[0]?.languageCode;
  return isSupportedLanguage(deviceLanguageCode) ? deviceLanguageCode : 'en';
}

// eslint-disable-next-line import/no-named-as-default-member -- i18next's default export is the singleton instance itself; `.use`/`.changeLanguage` are its real methods, not a separate named export.
i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    th: { translation: th },
  },
  lng: detectInitialLanguage(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

/**
 * Reads a previously stored language preference from AsyncStorage and, if
 * present and different from the current language, switches to it. This is
 * async and must NOT block app startup — call it after initial mount.
 */
export async function loadStoredLanguage(): Promise<void> {
  try {
    const stored = await AsyncStorage.getItem(STORED_LANGUAGE_KEY);
    if (isSupportedLanguage(stored) && stored !== i18n.language) {
      // eslint-disable-next-line import/no-named-as-default-member -- see note above.
      await i18n.changeLanguage(stored);
    }
  } catch {
    // Ignore storage read failures and keep the synchronously-detected language.
  }
}

/**
 * Switches the active language at runtime and persists the choice so future
 * launches remember it.
 */
export async function setLanguage(lang: SupportedLanguage): Promise<void> {
  // eslint-disable-next-line import/no-named-as-default-member -- see note above.
  await i18n.changeLanguage(lang);
  try {
    await AsyncStorage.setItem(STORED_LANGUAGE_KEY, lang);
  } catch {
    // Ignore storage write failures; the in-memory language change still applies.
  }
}

export { SUPPORTED_LANGUAGES };
export default i18n;
