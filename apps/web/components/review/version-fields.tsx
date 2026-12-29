'use client'

import useSWR from 'swr'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import {
  VERDICT_LABEL,
  VERDICT_TONE_TEXT_CLASS,
  verdictsKey,
  verdictTone,
  type VerdictTone,
} from '@/lib/verdicts'
import type { AssetVersion, User, Verdict } from '@/types'
import { useT } from '@/i18n'

/**
 * The words a derived review status reads as, taken from the verdict labels so
 * there is no second copy of "Approved", "Changes needed" or "Rejected".
 */
const TONE_LABEL: Record<VerdictTone, string> = {
  rejected: VERDICT_LABEL.rejected,
  changes: VERDICT_LABEL.changes_requested,
  approved: VERDICT_LABEL.approved,
}

export interface VersionFieldsDetailsProps {
  assetId: string
  /**
   * The version on screen. Both rows belong to the version, not the asset, so
   * they follow the version switcher. No version means no rows.
   */
  version: Pick<AssetVersion, 'id' | 'created_by'> | null | undefined
}

/**
 * The two Fields-tab rows that describe the version on screen rather than the
 * asset: who uploaded it, and how its review reads.
 *
 * The verdicts use the same SWR key as the verdict controls (`verdictsKey`), so
 * a new verdict — or the SSE `approval_updated` revalidation — updates both at
 * once. The uploader's name comes from the users endpoint; a user that has
 * since been deleted simply resolves to no name.
 */
export function VersionFieldsDetails({ assetId, version }: VersionFieldsDetailsProps) {
  const t = useT()
  const createdBy = version?.created_by || null
  const usersKey = createdBy ? `/users?ids=${createdBy}` : null
  const { data: users, error: usersError } = useSWR<User[]>(usersKey, (key: string) =>
    api.get<User[]>(key),
  )

  const statusKey = version ? verdictsKey(assetId, version.id) : null
  const { data: verdicts, error: verdictsError } = useSWR<Verdict[]>(statusKey, (key: string) =>
    api.get<Verdict[]>(key),
  )

  // Hooks run for every render above, before this version-less early return.
  if (!version) return null

  const uploaderName = !createdBy
    ? t('Unknown')
    : users !== undefined
      ? (users.find((user) => user.id === createdBy)?.name ?? t('Unknown'))
      : usersError
        ? t('Unknown')
        : '…'

  const tone = verdicts !== undefined ? verdictTone(verdicts) : null
  const statusLabel =
    verdicts === undefined
      ? verdictsError
        ? t('Unknown')
        : '…'
      : tone
        ? t(TONE_LABEL[tone])
        : t('Pending review')

  return (
    <>
      <div
        data-testid="version-uploader-field"
        className="flex items-center justify-between"
      >
        <span className="text-xs text-text-tertiary">{t("Uploader")}</span>
        <span
          title={uploaderName}
          className="text-xs text-text-primary font-medium truncate ml-4"
        >
          {uploaderName}
        </span>
      </div>
      <div
        data-testid="version-review-status-field"
        className="flex items-center justify-between"
      >
        <span className="text-xs text-text-tertiary">{t("Review status")}</span>
        <span
          data-tone={tone ?? undefined}
          className={cn('text-xs', tone ? VERDICT_TONE_TEXT_CLASS[tone] : 'text-text-tertiary')}
        >
          {statusLabel}
        </span>
      </div>
    </>
  )
}
