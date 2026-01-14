import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

// 日本語
import jaCommon from './locales/ja/common.json'
import jaPanel from './locales/ja/panel.json'
import jaSettings from './locales/ja/settings.json'
import jaSecret from './locales/ja/secret.json'

// 英語
import enCommon from './locales/en/common.json'
import enPanel from './locales/en/panel.json'
import enSettings from './locales/en/settings.json'
import enSecret from './locales/en/secret.json'

const resources = {
  ja: {
    common: jaCommon,
    panel: jaPanel,
    settings: jaSettings,
    secret: jaSecret,
  },
  en: {
    common: enCommon,
    panel: enPanel,
    settings: enSettings,
    secret: enSecret,
  },
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    defaultNS: 'common',
    ns: ['common', 'panel', 'settings', 'secret'],
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'pastit-language',
      caches: ['localStorage'],
    },
    interpolation: {
      escapeValue: false,
    },
  })

export default i18n

// 言語を変更する関数（設定からの呼び出し用）
export async function changeLanguage(lng: string): Promise<void> {
  if (lng === 'system') {
    // システム言語を取得
    const systemLang = navigator.language.split('-')[0]
    const actualLang = systemLang === 'ja' ? 'ja' : 'en'
    await i18n.changeLanguage(actualLang)
    // 'system'設定はlocalStorageに保存しない（毎回システム言語を検出させる）
    localStorage.removeItem('pastit-language')
  } else {
    await i18n.changeLanguage(lng)
    localStorage.setItem('pastit-language', lng)
  }
}

// 現在の言語設定を取得（'system' | 'ja' | 'en'）
export function getLanguageSetting(): string {
  const stored = localStorage.getItem('pastit-language')
  return stored || 'system'
}
