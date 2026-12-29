'use client'

import { useT } from '@/i18n'

/** The tagline under the sign-in card. A client component so the server auth
 * layout can keep its generateMetadata export while the line follows the UI
 * language. */
export function AuthFooter() {
  const t = useT()
  return (
    <p className="relative mt-8 text-2xs text-text-tertiary">
      {t('Collaborative media review & approval')}
    </p>
  )
}
