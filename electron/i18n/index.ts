import i18next from 'i18next'
import { app } from 'electron'
import ja from './locales/ja.json'
import en from './locales/en.json'

let currentLanguageSetting: 'system' | 'ja' | 'en' = 'system'

export async function initMainI18n(languageSetting?: 'system' | 'ja' | 'en'): Promise<void> {
  currentLanguageSetting = languageSetting || 'system'

  // 実際の言語を決定
  const language = resolveLanguage(currentLanguageSetting)

  await i18next.init({
    lng: language,
    fallbackLng: 'en',
    resources: {
      ja: { translation: ja },
      en: { translation: en },
    },
  })
}

function resolveLanguage(setting: 'system' | 'ja' | 'en'): string {
  if (setting === 'system') {
    const systemLocale = app.getLocale()
    const systemLanguage = systemLocale.split('-')[0]
    return systemLanguage === 'ja' ? 'ja' : 'en'
  }
  return setting
}

export function t(key: string, options?: Record<string, unknown>): string {
  return i18next.t(key, options)
}

export async function changeLanguage(setting: 'system' | 'ja' | 'en'): Promise<void> {
  currentLanguageSetting = setting
  const language = resolveLanguage(setting)
  await i18next.changeLanguage(language)
}

export function getCurrentLanguage(): string {
  return i18next.language
}

export function getLanguageSetting(): 'system' | 'ja' | 'en' {
  return currentLanguageSetting
}
