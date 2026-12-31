import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ANNOTATION_DURATION_SECONDS,
  annotationRangesFor,
  annotationTimecodeSpan,
  commentTimecodeRanges,
  defaultAnnotationRange,
  isTimeInAnnotationRanges,
  isValidAnnotationRange,
  normalizeAnnotationRanges,
  roundAnnotationTime,
} from '../annotation-time'

describe('annotation time ranges', () => {
  it('reads an annotation’s explicit range list, sorted, including multiple spans', () => {
    expect(
      annotationRangesFor({
        timecode_start: 8,
        timecode_end: 10,
        annotation: { ranges: [{ start: 8, end: 10 }, { start: 2, end: 4 }] },
      }),
    ).toEqual([
      { start: 2, end: 4 },
      { start: 8, end: 10 },
    ])
  })

  it('gives a legacy comment without an end the default two-second window', () => {
    const ranges = annotationRangesFor({ timecode_start: 2, timecode_end: null })
    expect(ranges).toEqual([{ start: 2, end: 2 + DEFAULT_ANNOTATION_DURATION_SECONDS }])
  })

  it('never stretches a malformed or missing end to the end of the video', () => {
    expect(annotationRangesFor({ timecode_start: 2, timecode_end: 1 })).toEqual([
      { start: 2, end: 4 },
    ])
    expect(annotationRangesFor({ timecode_start: 2, timecode_end: 2 })).toEqual([
      { start: 2, end: 4 },
    ])
  })

  it('treats a comment with no timecode (an image annotation) as untimed', () => {
    expect(annotationRangesFor({ timecode_start: null, timecode_end: null })).toEqual([])
    expect(annotationRangesFor(null)).toEqual([])
    expect(annotationRangesFor({ annotation: { ranges: [] } })).toEqual([])
  })

  it('builds a two-second range from the exact playhead for a new drawing', () => {
    expect(defaultAnnotationRange(2)).toEqual({ start: 2, end: 4 })
    // Regression: rounding 3.875 up to 3.88 pushed the current frame outside
    // its own range, hiding the draft canvas (`invisible pointer-events-none`)
    // and making drawing impossible on many frames.
    expect(defaultAnnotationRange(3.875)).toEqual({ start: 3.875, end: 5.875 })
    expect(
      isTimeInAnnotationRanges([defaultAnnotationRange(3.875)], 3.875),
    ).toBe(true)
  })

  it('is inclusive at both ends and hides the drawing in gaps and outside', () => {
    const ranges = [
      { start: 2, end: 4 },
      { start: 8, end: 10 },
    ]
    expect(isTimeInAnnotationRanges(ranges, 1.99)).toBe(false)
    expect(isTimeInAnnotationRanges(ranges, 2)).toBe(true)
    expect(isTimeInAnnotationRanges(ranges, 3.5)).toBe(true)
    expect(isTimeInAnnotationRanges(ranges, 4)).toBe(true)
    expect(isTimeInAnnotationRanges(ranges, 5)).toBe(false)
    expect(isTimeInAnnotationRanges(ranges, 4.01)).toBe(false)
    expect(isTimeInAnnotationRanges(ranges, 8)).toBe(true)
    expect(isTimeInAnnotationRanges(ranges, 10)).toBe(true)
    expect(isTimeInAnnotationRanges(ranges, 10.01)).toBe(false)
  })

  it('lets an untimed (image) annotation show unconditionally', () => {
    expect(isTimeInAnnotationRanges([], 99)).toBe(true)
    expect(isTimeInAnnotationRanges(null, 99)).toBe(true)
  })

  it('normalizes to valid ranges only, ordered by start', () => {
    expect(
      normalizeAnnotationRanges([
        { start: 8, end: 10 },
        { start: 4, end: 2 },
        { start: 2, end: 4 },
        { start: -1, end: 1 },
      ]),
    ).toEqual([
      { start: 2, end: 4 },
      { start: 8, end: 10 },
    ])
  })

  it('rejects a range whose end is not after its start', () => {
    expect(isValidAnnotationRange({ start: 2, end: 4 })).toBe(true)
    expect(isValidAnnotationRange({ start: 4, end: 2 })).toBe(false)
    expect(isValidAnnotationRange({ start: 2, end: 2 })).toBe(false)
    expect(isValidAnnotationRange(null)).toBe(false)
  })

  it('rounds dragged seconds to hundredths', () => {
    expect(roundAnnotationTime(2.516)).toBe(2.52)
  })

  it('computes the overall comment timecode span from the ranges', () => {
    expect(
      annotationTimecodeSpan([
        { start: 8, end: 10 },
        { start: 2, end: 4 },
      ]),
    ).toEqual({ start: 2, end: 10 })
    expect(annotationTimecodeSpan([])).toBeNull()
  })

  it('prints every explicit range for the comment badge but invents none for a point comment', () => {
    expect(
      commentTimecodeRanges({
        timecode_start: 2,
        timecode_end: 10,
        annotation: { ranges: [{ start: 2, end: 4 }, { start: 8, end: 10 }] },
      }),
    ).toEqual([
      { start: 2, end: 4 },
      { start: 8, end: 10 },
    ])
    expect(commentTimecodeRanges({ timecode_start: 2, timecode_end: 5 })).toEqual([
      { start: 2, end: 5 },
    ])
    expect(commentTimecodeRanges({ timecode_start: 2, timecode_end: null })).toEqual([])
  })
})
