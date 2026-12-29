import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import kk from './kk.json'
import ru from './ru.json'

export const SUPPORTED_LANGUAGES = ['kk', 'ru'] as const
export type Language = (typeof SUPPORTED_LANGUAGES)[number]

export const LANGUAGE_STORAGE_KEY = 'malesep.lang'

// First visit: browser language decides ("ru-RU" -> ru, "kk-KZ" -> kk, anything else -> kk).
// After the user picks a language it is saved in localStorage and wins next time.
void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      kk: { translation: kk },
      ru: { translation: ru },
    },
    supportedLngs: SUPPORTED_LANGUAGES,
    nonExplicitSupportedLngs: true,
    load: 'languageOnly',
    fallbackLng: 'kk',
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      caches: ['localStorage'],
    },
    interpolation: { escapeValue: false }, // React already escapes output
  })

// Keep <html lang="..."> in sync (screen readers, browser translation prompts).
document.documentElement.lang = i18n.resolvedLanguage ?? 'kk'
i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng
})

/** The language on screen, always one of the supported ones. */
export function currentLanguage(): Language {
  return i18n.resolvedLanguage === 'ru' ? 'ru' : 'kk'
}

export default i18n
