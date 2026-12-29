import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nProvider, translate, type TranslateFn } from '@/i18n'
import { verdictCountToneLabel } from '@/lib/verdicts'
import type { DeletedAssetVersion, Verdict } from '@/types'
import { verdictCountToneLabelText } from '../verdict-count-label'
import { VerdictIndicator } from '../verdict-indicator'
import { restorableFor } from '../version-switcher'

const en: TranslateFn = (key, vars) => translate('en', key, vars)
const zh: TranslateFn = (key, vars) => translate('zh-CN', key, vars)

function makeVerdict(partial: Partial<Verdict> & { id: string }): Verdict {
  return {
    version_id: 'v1',
    status: 'approved',
    note: null,
    created_at: '2026-11-18T10:00:00Z',
    updated_at: '2026-11-18T10:00:00Z',
    who: { kind: 'team', name: 'Priya', avatar_url: null, avatar_color: null, is_guest: false },
    via_link_title: null,
    is_mine: false,
    ...partial,
  }
}

function makeDeleted(partial: Partial<DeletedAssetVersion> = {}): DeletedAssetVersion {
  return {
    id: 'v2',
    asset_id: 'asset-1',
    version_number: 2,
    processing_status: 'ready',
    created_by: 'user-1',
    created_at: '',
    deleted_at: '2026-11-01T00:00:00Z',
    restorable_until: null,
    ...partial,
  }
}

describe('review i18n', () => {
  it('keeps the verdict count/tone label identical in English', () => {
    for (const count of [1, 2, 5]) {
      for (const tone of ['approved', 'changes', 'rejected'] as const) {
        expect(verdictCountToneLabelText(en, count, tone)).toBe(verdictCountToneLabel(count, tone))
      }
    }
  })

  it('translates the verdict count/tone label for Chinese', () => {
    expect(verdictCountToneLabelText(zh, 1, 'approved')).toBe('1 条审核结论，已通过')
    expect(verdictCountToneLabelText(zh, 3, 'changes')).toBe('3 条审核结论，需修改')
  })

  it('translates the verdict indicator, its tones and the link it came through', async () => {
    const user = userEvent.setup()
    const dana = makeVerdict({
      id: 'd1',
      status: 'changes_requested',
      who: { kind: 'external', name: 'Dana', avatar_url: null, avatar_color: null, is_guest: true },
      via_link_title: 'Client review',
    })
    render(
      <I18nProvider initialLocale="zh-CN">
        <VerdictIndicator verdicts={[makeVerdict({ id: 'p1' }), dana]} canRemove={false} />
      </I18nProvider>,
    )

    const trigger = screen.getByRole('button', { name: '2 条审核结论，需修改' })
    await user.click(trigger)

    expect(screen.getByText('需修改')).toBeInTheDocument()
    expect(screen.getByText('通过 Client review')).toBeInTheDocument()
    expect(screen.getByText('访客')).toBeInTheDocument()
  })

  it('translates the restorable window, while the helper stays English without a translator', () => {
    const now = Date.parse('2026-11-04T12:00:00Z')
    const thirty = makeDeleted({ restorable_until: '2026-12-04T11:00:00Z' })
    expect(restorableFor(thirty, now, zh)).toBe('可恢复，还剩 30 天')
    expect(restorableFor(thirty, now)).toBe('restorable for 30 days')
    expect(
      restorableFor(makeDeleted({ restorable_until: '2026-11-05T11:00:00Z' }), now, zh),
    ).toBe('可恢复，还剩 1 天')
    expect(
      restorableFor(makeDeleted({ restorable_until: '2026-11-04T11:00:00Z' }), now, zh),
    ).toBe('下次清理时移除')
  })
})
