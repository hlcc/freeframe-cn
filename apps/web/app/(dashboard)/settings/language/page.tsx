'use client'

import * as React from 'react'
import { Check, Languages } from 'lucide-react'
import { cn } from '@/lib/utils'
import { LOCALE_LABELS, SUPPORTED_LOCALES, useI18n, type Locale } from '@/i18n'

/** Descriptions of each language, shown in the current interface language. */
const LOCALE_DESCRIPTIONS: Record<Locale, string> = {
  en: 'Use English for the interface.',
  'zh-CN': 'Use Simplified Chinese for the interface.',
}

/**
 * Fork customization: interface language picker. The translation itself is a
 * source-level i18n layer (apps/web/i18n); this page only stores the
 * per-browser choice.
 */
export default function LanguagePage() {
  const { locale, setLocale, t } = useI18n()

  return (
    <div className="p-6 max-w-2xl">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-muted">
          <Languages className="h-5 w-5 text-text-primary" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-text-primary">{t("Language")}</h2>
          <p className="text-sm text-text-tertiary mt-1">
            {t("Choose the language used for the interface. Your choice is saved in this browser.")}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label={t("Language")}>
        {SUPPORTED_LOCALES.map((value) => {
          const active = locale === value
          return (
            <button
              key={value}
              type="button"
              onClick={() => setLocale(value)}
              aria-pressed={active}
              lang={value}
              className={cn(
                'relative flex flex-col items-start gap-1.5 rounded-xl border p-4 text-left transition-all',
                active
                  ? 'border-accent bg-accent/5 ring-1 ring-accent/30'
                  : 'border-border bg-bg-secondary hover:bg-bg-tertiary hover:border-border-focus',
              )}
            >
              <span className="text-sm font-medium text-text-primary">{LOCALE_LABELS[value]}</span>
              <span className="text-2xs text-text-tertiary">{t(LOCALE_DESCRIPTIONS[value])}</span>
              {active && (
                <span className="absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <Check className="h-3 w-3" />
                </span>
              )}
            </button>
          )
        })}
      </div>

      <p className="mt-4 text-xs text-text-tertiary">
        {t("Tip: with no choice saved, the app follows your browser language (Chinese browsers start in Chinese). This setting is stored per browser and does not change other users' language.")}
      </p>
    </div>
  )
}
