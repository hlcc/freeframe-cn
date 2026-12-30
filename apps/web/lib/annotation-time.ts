/**
 * The time span an annotation is shown for.
 *
 * A drawing belongs to a comment with a timecode range: `timecode_start` is
 * the frame it was drawn on and `timecode_end` is how long it should stay on
 * screen. Annotations used to have no end, so once opened they sat over the
 * rest of the video; those old rows (and a malformed range) fall back to a
 * short, fixed window from their start rather than stretching to the end.
 */
export interface AnnotationTimeRange {
  start: number
  end: number
}

/** Length of a new annotation's range, and of the legacy no-end fallback. */
export const DEFAULT_ANNOTATION_DURATION_SECONDS = 2

/** A sub-frame rounding allowance for "is the playhead inside the range". */
const RANGE_EPSILON = 0.001

/** Round an editable number of seconds to hundredths (below one PAL frame). */
export function roundAnnotationTime(seconds: number): number {
  return Math.round(seconds * 100) / 100
}

/** A new annotation drawn at `playheadTime` shows for the default two seconds. */
export function defaultAnnotationRange(playheadTime: number): AnnotationTimeRange {
  const start = Math.max(0, roundAnnotationTime(playheadTime))
  return { start, end: start + DEFAULT_ANNOTATION_DURATION_SECONDS }
}

/**
 * The annotation range a comment describes.
 *
 * `null` means "no timed range" — an image annotation, or a comment with no
 * timecode at all; those show for as long as they are active. A timed comment
 * with no end (legacy rows, or API clients that only send a start) gets the
 * default duration so it cannot stick to the end of the video.
 */
export function annotationRangeFor(
  comment: { timecode_start?: number | null; timecode_end?: number | null } | null | undefined,
): AnnotationTimeRange | null {
  const start = comment?.timecode_start
  if (start === null || start === undefined || !Number.isFinite(start)) return null
  const clampedStart = Math.max(0, start)
  const end = comment?.timecode_end
  if (end !== null && end !== undefined && Number.isFinite(end) && end > clampedStart) {
    return { start: clampedStart, end }
  }
  return { start: clampedStart, end: clampedStart + DEFAULT_ANNOTATION_DURATION_SECONDS }
}

/** Whether a playhead position is inside an annotation range. */
export function isTimeInAnnotationRange(
  range: AnnotationTimeRange | null | undefined,
  time: number,
): boolean {
  if (!range) return true
  if (!Number.isFinite(time)) return false
  return time >= range.start - RANGE_EPSILON && time <= range.end + RANGE_EPSILON
}

/** A manually edited range is usable only when it ends after it starts. */
export function isValidAnnotationRange(
  range: AnnotationTimeRange | null | undefined,
): range is AnnotationTimeRange {
  return (
    !!range &&
    Number.isFinite(range.start) &&
    Number.isFinite(range.end) &&
    range.start >= 0 &&
    range.end > range.start
  )
}
