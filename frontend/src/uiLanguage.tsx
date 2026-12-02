import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { uiMessages } from './data/uiMessages'
import type { Locale } from './types/template'

const preference = 'cta-studio:ui-language'
const UiLanguage = createContext({ language: 'ko' as Locale, setLanguage: (_language: Locale) => {} })

export function UiLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Locale>(() => {
    try {
      const saved = localStorage.getItem(preference)
      if (saved === 'en' || saved === 'ja') return saved
    } catch { /* The editor can run without browser preferences. */ }
    return 'ko'
  })
  useEffect(() => {
    document.documentElement.lang = language
    try { localStorage.setItem(preference, language) } catch { /* Keep the current session usable. */ }
  }, [language])
  return <UiLanguage.Provider value={{ language, setLanguage }}>{children}</UiLanguage.Provider>
}

const english = {
  '언어 / Language': 'Ad Content Language',
  'CTA를 생성할 수 없습니다. 백엔드 연결을 확인한 후 다시 시도해 주세요.':
    'Unable to generate the CTA. Check the backend connection and try again.',
}
const messagePatterns: Array<[RegExp, string, string[]]> = [
  [/^Unable to open Workspace: (.+)$/s, 'Unable to open Workspace: {detail}', ['detail']],
  [/^Unable to save project: (.+)$/s, 'Unable to save project: {detail}', ['detail']],
  [/^Unable to save export: (.+)$/s, 'Unable to save export: {detail}', ['detail']],
  [/^Upload failed \((\d+)\)$/, 'Upload failed ({status})', ['status']],
  [/^Upload size mismatch: expected (\d+), received (\d+) bytes\.$/, 'Upload size mismatch: expected {expected}, received {actual} bytes.', ['expected', 'actual']],
  [/^Cannot copy (.+)\. Upload the original file or use a URL that permits downloads\.$/, 'Cannot copy {asset}. Upload the original file or use a URL that permits downloads.', ['asset']],
  [/^Cannot copy (.+) \(HTTP (\d+)\)\.$/, 'Cannot copy {asset} (HTTP {status}).', ['asset', 'status']],
  [/^(.+) returned an HTML page instead of a resource\.$/, '{asset} returned an HTML page instead of a resource.', ['asset']],
  [/^Embedded video needs a local MP4 or WebM source for (HTML|ZIP) export\.$/, 'Embedded video needs a local MP4 or WebM source for {format} export.', ['format']],
  [/^Template definition not found: (.+)$/, 'Template definition not found: {detail}', ['detail']],
]

export function useUiLanguage() {
  const { language, setLanguage } = useContext(UiLanguage)
  const t = (key: string, values?: Record<string, string | number>) => {
    const entry = Object.hasOwn(uiMessages, key) ? uiMessages[key] : undefined
    const text = language === 'en'
      ? (Object.hasOwn(english, key) ? english[key as keyof typeof english] : key)
      : entry?.[language === 'ko' ? 0 : 1] ?? key
    return values ? text.replace(/\{(\w+)\}/g, (token, name: string) => String(values[name] ?? token)) : text
  }
  const message = (raw: string) => {
    const key = raw.replace(/^(?:Error|TypeError|SyntaxError|NotAllowedError|NotFoundError): /, '')
    if (Object.hasOwn(uiMessages, key)) return t(key)
    if (/^(?:Unexpected token|Expected .+ in JSON|No number after minus sign in JSON|Unterminated string in JSON)/.test(key)) {
      return t('Invalid JSON')
    }
    for (const [pattern, messageKey, names] of messagePatterns) {
      const match = key.match(pattern)
      if (match) return t(messageKey, Object.fromEntries(names.map((name, index) => [name, match[index + 1]])))
    }
    return language === 'en' ? key : key ? t('Operation failed.') : ''
  }
  return { language, setLanguage, t, message }
}
