import { VERDICT_LABEL, type VerdictTone } from '@/lib/verdicts'
import type { TranslateFn } from '@/i18n'

/** The verdict labels `lib/verdicts` builds `verdictCountToneLabel` from. */
const TONE_KEY: Record<VerdictTone, string> = {
  approved: VERDICT_LABEL.approved,
  changes: VERDICT_LABEL.changes_requested,
  rejected: VERDICT_LABEL.rejected,
}

/**
 * `verdictCountToneLabel` in the UI language. The English wording matches the
 * helper in `lib/verdicts` exactly ("3 verdicts, changes needed"), so tests and
 * the accessible name stay the same in English while Chinese follows the UI.
 */
export function verdictCountToneLabelText(
  t: TranslateFn,
  count: number,
  tone: VerdictTone,
): string {
  const toneLabel = t(TONE_KEY[tone]).toLowerCase()
  return count === 1
    ? t('1 verdict, {{tone}}', { tone: toneLabel })
    : t('{{count}} verdicts, {{tone}}', { count, tone: toneLabel })
}
