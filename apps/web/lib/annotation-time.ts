/**
 * The time spans an annotation is shown for.
 *
 * A drawing belongs to a comment with one or more timecode ranges. A range
 * starts on the frame the drawing was made on, but instead of sticking to the
 * end of the video (or to one fixed end) each range is a [start, end] pair the
 * reviewer sets; one comment can carry several non-contiguous spans.
 *
 * The first range is mirrored onto the comment's `timecode_start` /
 * `timecode_end` so older list / export code keeps working; the authoritative
 * list lives on the annotation (`annotation.ranges`). Rows saved before that
 * list existed fall back to their single comment range, or — when a legacy
 * annotation has only a start — to a short two-second window from it.
 */
export interface AnnotationTimeRange {
  start: number
  end: number
}

/** Length of a new annotation's first range, and of the legacy no-end fallback. */
export const DEFAULT_ANNOTATION_DURATION_SECONDS = 2

/** The smallest allowed gap between a range's start and end. */
export const MIN_ANNOTATION_RANGE_SECONDS = 0.05

/**
 * A small tolerance for "is the playhead inside the range": covers float
 * noise and a frame's rounding without making a visibly-adjacent frame count.
 */
const RANGE_EPSILON = 0.005

/** Round an edited/dragged time to hundredths (below one PAL frame). */
export function roundAnnotationTime(seconds: number): number {
  return Math.round(seconds * 100) / 100
}

/**
 * A new annotation drawn at `playheadTime` shows for the default two seconds.
 *
 * `start` is the exact playhead, never rounded up: rounding 3.875 to 3.88
 * pushed the current frame just outside its own range, which hid the draft
 * canvas and made drawing impossible on many frames.
 */
export function defaultAnnotationRange(playheadTime: number): AnnotationTimeRange {
  const start = Number.isFinite(playheadTime) ? Math.max(0, playheadTime) : 0
  return { start, end: start + DEFAULT_ANNOTATION_DURATION_SECONDS }
}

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

/** Valid ranges only, copied and ordered by start. */
export function normalizeAnnotationRanges(
  ranges: AnnotationTimeRange[] | null | undefined,
): AnnotationTimeRange[] {
  if (!Array.isArray(ranges)) return []
  return ranges
    .filter(isValidAnnotationRange)
    .map((range) => ({ start: range.start, end: range.end }))
    .sort((a, b) => a.start - b.start || a.end - b.end)
}

/**
 * The annotation's visible spans from an API comment.
 *
 * Prefers the annotation's explicit range list; falls back to the comment's
 * single timecode_start/end; a timed annotation with no end (legacy) gets the
 * default two-second window rather than stretching to the end of the video.
 * Returns `[]` when the annotation is untimed (image) or has no timecode.
 */
export function annotationRangesFor(
  comment:
    | {
        timecode_start?: number | null
        timecode_end?: number | null
        annotation?: { ranges?: AnnotationTimeRange[] | null } | null
      }
    | null
    | undefined,
): AnnotationTimeRange[] {
  const stored = normalizeAnnotationRanges(comment?.annotation?.ranges)
  if (stored.length > 0) return stored

  const start = comment?.timecode_start
  if (start === null || start === undefined || !Number.isFinite(start)) return []
  const clampedStart = Math.max(0, start)
  const end = comment?.timecode_end
  if (end !== null && end !== undefined && Number.isFinite(end) && end > clampedStart) {
    return [{ start: clampedStart, end }]
  }
  return [{ start: clampedStart, end: clampedStart + DEFAULT_ANNOTATION_DURATION_SECONDS }]
}

/**
 * The range(s) to *print* for a comment's timecode badge: explicit annotation
 * ranges, or an explicit comment start/end. Never invents an end for a plain
 * point comment.
 */
export function commentTimecodeRanges(
  comment:
    | {
        timecode_start?: number | null
        timecode_end?: number | null
        annotation?: { ranges?: AnnotationTimeRange[] | null } | null
      }
    | null
    | undefined,
): AnnotationTimeRange[] {
  const stored = normalizeAnnotationRanges(comment?.annotation?.ranges)
  if (stored.length > 0) return stored
  const start = comment?.timecode_start
  const end = comment?.timecode_end
  if (
    start !== null &&
    start !== undefined &&
    end !== null &&
    end !== undefined &&
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    end > start &&
    start >= 0
  ) {
    return [{ start, end }]
  }
  return []
}

/** Whether a playhead position is inside any of the annotation's ranges. */
export function isTimeInAnnotationRanges(
  ranges: AnnotationTimeRange[] | null | undefined,
  time: number,
): boolean {
  const valid = normalizeAnnotationRanges(ranges)
  // Untimed annotation (image) — show whenever it is active.
  if (valid.length === 0) return true
  if (!Number.isFinite(time)) return false
  return valid.some(
    (range) => time >= range.start - RANGE_EPSILON && time <= range.end + RANGE_EPSILON,
  )
}

/** Overall comment timecode span for the given ranges (null when none valid). */
export function annotationTimecodeSpan(
  ranges: AnnotationTimeRange[] | null | undefined,
): AnnotationTimeRange | null {
  const valid = normalizeAnnotationRanges(ranges)
  if (valid.length === 0) return null
  return {
    start: Math.min(...valid.map((r) => r.start)),
    end: Math.max(...valid.map((r) => r.end)),
  }
}
