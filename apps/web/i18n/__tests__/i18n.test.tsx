import * as React from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { I18nProvider, useI18n, useT } from '../I18nProvider'
import { formatMessage, hasTranslation, translate } from '../translate'
import {
  LOCALE_COOKIE,
  LOCALE_STORAGE_KEY,
  normalizeLocale,
  persistLocale,
  readStoredLocale,
  resolveAcceptLanguage,
} from '../locale'

beforeEach(() => {
  window.localStorage.clear()
  document.cookie = `${LOCALE_COOKIE}=; path=/; max-age=0`
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('translate / formatMessage', () => {
  it('looks up Chinese messages and falls back to the English key', () => {
    expect(translate('zh-CN', 'Cancel')).toBe('取消')
    expect(translate('en', 'Cancel')).toBe('Cancel')
    expect(translate('zh-CN', 'A string nobody translated yet')).toBe(
      'A string nobody translated yet',
    )
  })

  it('interpolates {{name}} placeholders in both languages', () => {
    expect(
      translate('zh-CN', 'Delete "{{name}}"?', { name: 'Sunset.mov' }),
    ).toBe('删除“Sunset.mov”？')
    expect(formatMessage('Hello {{ name }}, you have {{count}} items', { name: 'Lin', count: 3 })).toBe(
      'Hello Lin, you have 3 items',
    )
    // Unknown placeholders stay visible rather than becoming "undefined".
    expect(formatMessage('Hi {{missing}}', {})).toBe('Hi {{missing}}')
  })

  it('reports whether a key has a Chinese entry', () => {
    expect(hasTranslation('Cancel')).toBe(true)
    expect(hasTranslation('A string nobody translated yet')).toBe(false)
  })
})

describe('locale helpers', () => {
  it('normalises supported language tags', () => {
    expect(normalizeLocale('zh')).toBe('zh-CN')
    expect(normalizeLocale('zh-CN')).toBe('zh-CN')
    expect(normalizeLocale('zh-TW')).toBe('zh-CN')
    expect(normalizeLocale('en-US')).toBe('en')
    expect(normalizeLocale('fr-FR')).toBeNull()
    expect(normalizeLocale(null)).toBeNull()
  })

  it('picks a locale from Accept-Language by quality', () => {
    expect(resolveAcceptLanguage('zh-CN,zh;q=0.9,en;q=0.8')).toBe('zh-CN')
    expect(resolveAcceptLanguage('en-US,en;q=0.9')).toBe('en')
    expect(resolveAcceptLanguage('fr-FR,zh;q=0.7,en;q=0.8')).toBe('en')
    expect(resolveAcceptLanguage('fr-FR,de;q=0.9')).toBe('en')
    expect(resolveAcceptLanguage(null)).toBe('en')
  })

  it('persists the choice in both localStorage and the cookie', () => {
    persistLocale('zh-CN')
    expect(readStoredLocale()).toBe('zh-CN')
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('zh-CN')
    expect(document.cookie).toContain(`${LOCALE_COOKIE}=zh-CN`)
  })
})

function Probe() {
  const { locale, setLocale } = useI18n()
  const t = useT()
  const [name, setName] = React.useState('Sunset.mov')
  return (
    <div>
      <h1>{t('Settings')}</h1>
      <p title={t('Search projects')}>{t('Delete "{{name}}"?', { name })}</p>
      <input placeholder={t('Search projects')} />
      <span data-testid="locale">{locale}</span>
      <button type="button" onClick={() => setLocale('en')}>
        to-en
      </button>
      <button type="button" onClick={() => setLocale('zh-CN')}>
        to-zh
      </button>
      <button type="button" onClick={() => setName('Next Cut.mov')}>
        rename
      </button>
    </div>
  )
}

describe('I18nProvider', () => {
  it('renders the initial locale and re-renders every consumer on switch', async () => {
    render(
      <I18nProvider initialLocale="zh-CN">
        <Probe />
      </I18nProvider>,
    )
    expect(screen.getByRole('heading').textContent).toBe('设置')
    expect(screen.getByText('删除“Sunset.mov”？')).toBeInTheDocument()
    expect((screen.getByPlaceholderText('搜索项目') as HTMLInputElement).placeholder).toBe(
      '搜索项目',
    )
    expect(screen.getByTitle('搜索项目')).toBeInTheDocument()
    expect(screen.getByTestId('locale').textContent).toBe('zh-CN')
    expect(document.documentElement.lang).toBe('zh-CN')

    // Dynamic values interpolate through t().
    await act(async () => {
      screen.getByText('rename').click()
    })
    expect(screen.getByText('删除“Next Cut.mov”？')).toBeInTheDocument()

    // Switching locale updates all consumers and persists the choice.
    await act(async () => {
      screen.getByText('to-en').click()
    })
    expect(screen.getByRole('heading').textContent).toBe('Settings')
    expect(screen.getByText('Delete "Next Cut.mov"?')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Search projects')).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
    expect(window.localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('en')
    expect(document.cookie).toContain(`${LOCALE_COOKIE}=en`)

    await act(async () => {
      screen.getByText('to-zh').click()
    })
    expect(screen.getByRole('heading').textContent).toBe('设置')
  })

  it('falls back to English for missing translations', () => {
    render(
      <I18nProvider initialLocale="zh-CN">
        <h1>{'Untranslated heading'}</h1>
      </I18nProvider>,
    )
    expect(screen.getByRole('heading').textContent).toBe('Untranslated heading')
  })
})
