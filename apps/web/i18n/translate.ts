/**
 * Message lookup and interpolation for the source-level i18n layer.
 *
 * Keys are the English UI strings exactly as they appear in the source
 * (`t('Cancel')`); the Chinese dictionary maps them to their translations.
 * A missing Chinese entry falls back to the English key, so upstream strings
 * added by an upgrade stay usable until they are translated.
 *
 * Placeholders use double braces: `t('Delete "{{name}}"?', { name })`.
 */

import { DEFAULT_LOCALE, normalizeLocale, type Locale } from './locale'
import { zhCN, zhCNContext } from './zh-CN'

export type TranslateVars = Record<string, string | number> | undefined
export type TranslateFn = (key: string, vars?: TranslateVars, context?: string) => string

const PLACEHOLDER = /\{\{\s*([\w.-]+)\s*\}\}/g

/** Fill `{{name}}` placeholders; unknown placeholders are left visible. */
export function formatMessage(template: string, vars?: TranslateVars): string {
  if (!vars) return template
  return template.replace(PLACEHOLDER, (match, name: string) => {
    const value = vars[name]
    return value === undefined || value === null ? match : String(value)
  })
}

export function translate(
  locale: Locale,
  key: string,
  vars?: TranslateVars,
  context?: string,
): string {
  // A few English words mean different things in different places (e.g.
  // "Active" is an upload filter on a button and an account status elsewhere).
  // `context` picks a context-specific Chinese entry when one exists.
  const contextual = context ? zhCNContext[key]?.[context] : undefined
  const template = locale === 'zh-CN' ? (contextual ?? zhCN[key] ?? key) : key
  return formatMessage(template, vars)
}

/**
 * Locale for text produced outside React render (event handlers, store
 * messages, async helpers that cannot call a hook). The provider keeps this in
 * step with the active UI locale while it is mounted; outside a provider it is
 * the default (English), so unit tests keep seeing English.
 */
let activeLocale: Locale = DEFAULT_LOCALE

export function setActiveLocale(locale: Locale): void {
  activeLocale = locale
}

export function getActiveLocale(): Locale {
  return activeLocale
}

/**
 * Translate using the active UI locale, for non-hook code paths (event
 * handlers, store messages, async helpers). The root layout writes the
 * resolved locale to `<html lang>` before the client boots, so reading it
 * works even in a child effect that runs before the provider's own effects.
 */
export function tNow(key: string, vars?: TranslateVars, context?: string): string {
  let locale = activeLocale
  if (typeof document !== 'undefined') {
    const fromDocument = normalizeLocale(document.documentElement.lang)
    if (fromDocument) locale = fromDocument
  }
  return translate(locale, key, vars, context)
}

/** True when `key` has a Chinese entry (used by dictionary/coverage tests). */
export function hasTranslation(key: string, locale: Locale = 'zh-CN'): boolean {
  return locale !== 'zh-CN' || Object.prototype.hasOwnProperty.call(zhCN, key)
}


/** BCP 47 tag for Intl date/number formatting in the given UI locale. */
export function intlLocale(locale: Locale): string {
  return locale === 'zh-CN' ? 'zh-CN' : 'en-US'
}
