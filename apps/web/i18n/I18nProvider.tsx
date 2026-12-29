'use client'

/**
 * Source-level i18n provider.
 *
 * Components call `const t = useT()` and wrap their UI strings: `t('Cancel')`.
 * The language is chosen once (cookie + localStorage, see ./locale.ts); the
 * server reads the cookie / Accept-Language in the root layout and hands the
 * resolved locale in as `initialLocale`, so the first server-rendered paint is
 * already in the right language.
 *
 * Keys are English source strings; a missing Chinese entry falls back to the
 * English key (see ./translate.ts and ./zh-CN.ts).
 */

import * as React from 'react'
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  normalizeLocale,
  persistLocale,
  readStoredLocale,
  type Locale,
} from './locale'
import { setActiveLocale, translate, type TranslateFn } from './translate'

export interface I18nContextValue {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: TranslateFn
}

const fallbackContext: I18nContextValue = {
  locale: DEFAULT_LOCALE,
  setLocale: () => {},
  // Outside a provider (unit tests rendering a component alone) English keys
  // still interpolate, so components behave and assert the same.
  t: (key, vars, context) => translate(DEFAULT_LOCALE, key, vars, context),
}

const I18nContext = React.createContext<I18nContextValue>(fallbackContext)

export function I18nProvider({
  initialLocale = DEFAULT_LOCALE,
  children,
}: {
  /** Resolved on the server from the locale cookie / Accept-Language. */
  initialLocale?: Locale
  children: React.ReactNode
}) {
  const [locale, setLocaleState] = React.useState<Locale>(initialLocale)

  // A locale saved before this cookie existed (or in another tab) wins once
  // on the client. Normal choices keep localStorage and the cookie in step.
  React.useEffect(() => {
    const stored = readStoredLocale()
    if (stored && stored !== locale) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocaleState(stored)
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== LOCALE_STORAGE_KEY) return
      const next = normalizeLocale(event.newValue)
      if (next) setLocaleState(next)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
    // Run only on mount: `locale` is the server-provided starting value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  React.useEffect(() => {
    document.documentElement.lang = locale === 'zh-CN' ? 'zh-CN' : 'en'
    // Non-hook helpers (event handlers, stores) read this while the provider is
    // mounted; restore the previous value on unmount / locale switch.
    setActiveLocale(locale)
    return () => setActiveLocale(DEFAULT_LOCALE)
  }, [locale])

  const setLocale = React.useCallback((next: Locale) => {
    persistLocale(next)
    setLocaleState(next)
  }, [])

  const t = React.useCallback<TranslateFn>(
    (key, vars, context) => translate(locale, key, vars, context),
    [locale],
  )

  const value = React.useMemo<I18nContextValue>(
    () => ({ locale, setLocale, t }),
    [locale, setLocale, t],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

/** Full i18n context: current locale, setter, and `t`. */
export function useI18n(): I18nContextValue {
  return React.useContext(I18nContext)
}

/** Just the translation function — what most components need. */
export function useT(): TranslateFn {
  return React.useContext(I18nContext).t
}
