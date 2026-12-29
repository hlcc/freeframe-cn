/**
 * Locale storage and negotiation for the interface language.
 *
 * The chosen locale lives in a cookie (so the server can render the right
 * language on the first paint) and in localStorage (so a client-side change in
 * one tab is picked up by the others). With no saved choice the browser's
 * Accept-Language / navigator.languages decides; English is the fallback.
 */

export type Locale = 'en' | 'zh-CN'

export const DEFAULT_LOCALE: Locale = 'en'

export const SUPPORTED_LOCALES: readonly Locale[] = ['en', 'zh-CN']

/** Native names for the language picker — never translated. */
export const LOCALE_LABELS: Record<Locale, string> = {
  en: 'English',
  'zh-CN': '简体中文',
}

export const LOCALE_STORAGE_KEY = 'ff-locale'
export const LOCALE_COOKIE = 'ff-locale'
/** Same-tab notification for non-React helpers (e.g. store message lookups). */
export const LOCALE_CHANGE_EVENT = 'ff:locale-change'

export function normalizeLocale(value: string | null | undefined): Locale | null {
  if (!value) return null
  const v = value.trim().toLowerCase()
  if (v === 'zh' || v === 'zh-cn' || v.startsWith('zh-')) return 'zh-CN'
  if (v === 'en' || v.startsWith('en-')) return 'en'
  return null
}

/** First supported language the browser advertises, else English. */
export function detectBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return DEFAULT_LOCALE
  const candidates = navigator.languages?.length ? navigator.languages : [navigator.language]
  for (const candidate of candidates) {
    const locale = normalizeLocale(candidate)
    if (locale) return locale
  }
  return DEFAULT_LOCALE
}

export function readStoredLocale(): Locale | null {
  if (typeof window === 'undefined') return null
  try {
    return normalizeLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY))
  } catch {
    return null
  }
}

/**
 * Pick a locale from an Accept-Language header (`zh-CN,zh;q=0.9,en;q=0.8`).
 * Quality values are honoured; the first supported tag wins.
 */
export function resolveAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE
  const entries = header
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';')
      const q = params
        .map((p) => p.trim())
        .filter((p) => p.startsWith('q='))
        .map((p) => Number.parseFloat(p.slice(2)))[0]
      return { tag: tag.trim(), q: Number.isFinite(q) ? q : 1 }
    })
    .filter((entry) => entry.tag)
    .sort((a, b) => b.q - a.q)
  for (const entry of entries) {
    const locale = normalizeLocale(entry.tag)
    if (locale) return locale
  }
  return DEFAULT_LOCALE
}

export function persistLocale(locale: Locale): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Private mode / storage disabled: the in-memory choice still applies.
  }
  // One year, whole site. Deliberately not HttpOnly: the client keeps it in
  // step with localStorage, and it holds no sensitive data.
  document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(locale)}; path=/; max-age=31536000; SameSite=Lax`
  window.dispatchEvent(new CustomEvent(LOCALE_CHANGE_EVENT, { detail: locale }))
}
