'use client'

import * as React from 'react'
import { Camera, ImageIcon, ImageUp, Loader2, RotateCcw } from 'lucide-react'

import { api } from '@/lib/api'
import { cn, formatTimecode } from '@/lib/utils'
import { DotsMenu, MenuAction, MenuSeparator } from '@/components/shared/item-menu'
import { useToast } from '@/components/shared/toast'
import type { AssetVersion } from '@/types'
import { useT } from '@/i18n'

/** What each thumbnail endpoint answers: the version's thumbnail now. */
export interface ThumbnailResponse {
  thumbnail_url: string | null
  custom: boolean
}

/**
 * `version` with its first file marked as having a chosen thumbnail or not,
 * for the version on screen after the menu changed it.
 */
export function withThumbnailChoice(version: AssetVersion, custom: boolean): AssetVersion {
  const [first, ...rest] = version.files ?? []
  if (!first) return version
  return { ...version, files: [{ ...first, has_custom_thumbnail: custom }, ...rest] }
}

/**
 * A video version's thumbnail, chosen by hand (#703): an icon button in the
 * player's transport bar. Editors and owners only; the page decides whether
 * to show it.
 *
 * "Use current frame" is the main path: scrub, pause, set. It sends the
 * player's time and the server takes that frame from the original upload, so
 * the thumbnail never depends on which quality the player happened to be
 * streaming. "Upload image" takes a JPEG or PNG. "Reset to automatic" shows
 * only while a chosen thumbnail is in place, and is instant: the generated one
 * was kept.
 */
export function ThumbnailMenu({
  assetId,
  versionId,
  currentTime,
  hasCustom,
  onChanged,
  compact = false,
}: {
  assetId: string
  versionId: string
  /** The player's position in seconds, read when the menu entry is picked. */
  currentTime: number
  hasCustom: boolean
  /**
   * The server's answer after a change. The page puts it on the version it
   * shows, so the menu's reset entry follows at once, and refetches whatever
   * else shows the thumbnail.
   */
  onChanged: (result: ThumbnailResponse) => void
  /** The player's touch size: its compact row uses 44px targets. */
  compact?: boolean
}) {
  const t = useT()
  const toast = useToast()
  const [busy, setBusy] = React.useState(false)
  const fileInput = React.useRef<HTMLInputElement>(null)
  const base = `/assets/${assetId}/versions/${versionId}/thumbnail`

  const run = async (work: () => Promise<ThumbnailResponse>, done: string) => {
    setBusy(true)
    try {
      onChanged(await work())
      toast.success(done)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('Could not change the thumbnail'))
    } finally {
      setBusy(false)
    }
  }

  const setFromFrame = () =>
    run(
      () => api.put<ThumbnailResponse>(base, { time_seconds: Math.max(0, currentTime) }),
      t('Thumbnail set to the frame at {{timecode}}', { timecode: formatTimecode(currentTime) }),
    )

  const uploadImage = (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return run(() => api.upload<ThumbnailResponse>(`${base}/image`, form), t('Thumbnail image uploaded'))
  }

  const reset = () => run(() => api.delete<ThumbnailResponse>(base), t('Thumbnail reset to automatic'))

  return (
    <>
      <input
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png"
        className="hidden"
        data-testid="thumbnail-image-input"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void uploadImage(file)
        }}
      />
      <DotsMenu
        items={
          <>
            <MenuAction icon={Camera} onSelect={() => void setFromFrame()}>
              {t('Use current frame ({{timecode}})', { timecode: formatTimecode(currentTime) })}
            </MenuAction>
            <MenuAction icon={ImageUp} onSelect={() => fileInput.current?.click()}>
              {t("Upload image…")}
            </MenuAction>
            {hasCustom && (
              <>
                <MenuSeparator />
                <MenuAction icon={RotateCcw} onSelect={() => void reset()}>
                  {t("Reset to automatic")}
                </MenuAction>
              </>
            )}
          </>
        }
      >
        <button
          type="button"
          disabled={busy}
          aria-label={t("Thumbnail")}
          title={t("Set the thumbnail")}
          className={cn(
            'flex items-center justify-center rounded text-text-tertiary hover:text-text-primary hover:bg-bg-hover transition-colors disabled:opacity-60',
            compact ? 'h-11 w-11' : 'h-7 w-7',
          )}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
        </button>
      </DotsMenu>
    </>
  )
}
