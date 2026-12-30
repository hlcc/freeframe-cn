import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ANNOTATION_DURATION_SECONDS,
  annotationRangeFor,
  defaultAnnotationRange,
  isTimeInAnnotationRange,
  isValidAnnotationRange,
  roundAnnotationTime,
} from '../annotation-time'

describe('annotation time ranges', () => {
  it('reads a comment’s explicit start/end', () => {
    expect(annotationRangeFor({ timecode_start: 2, timecode_end: 4 })).toEqual({ start: 2, end: 4 })
  })

  it('gives a legacy comment without an end the default two-second window', () => {
    const range = annotationRangeFor({ timecode_start: 2, timecode_end: null })
    expect(range).toEqual({ start: 2, end: 2 + DEFAULT_ANNOTATION_DURATION_SECONDS })
  })

  it('never stretches a malformed or missing end to the end of the video', () => {
    expect(annotationRangeFor({ timecode_start: 2, timecode_end: 1 })).toEqual({ start: 2, end: 4 })
    expect(annotationRangeFor({ timecode_start: 2, timecode_end: 2 })).toEqual({ start: 2, end: 4 })
  })

  it('treats a comment with no timecode (an image annotation) as untimed', () => {
    expect(annotationRangeFor({ timecode_start: null, timecode_end: null })).toBeNull()
    expect(annotationRangeFor(null)).toBeNull()
  })

  it('builds a two-second range from the playhead for a new drawing', () => {
    expect(defaultAnnotationRange(2)).toEqual({ start: 2, end: 4 })
    expect(defaultAnnotationRange(2.517)).toEqual({ start: 2.52, end: 4.52 })
  })

  it('is inclusive at both ends and hides the drawing outside the range', () => {
    const range = { start: 2, end: 4 }
    expect(isTimeInAnnotationRange(range, 1.99)).toBe(false)
    expect(isTimeInAnnotationRange(range, 2)).toBe(true)
    expect(isTimeInAnnotationRange(range, 3.5)).toBe(true)
    expect(isTimeInAnnotationRange(range, 4)).toBe(true)
    expect(isTimeInAnnotationRange(range, 4.01)).toBe(false)
  })

  it('lets an untimed (image) annotation show unconditionally', () => {
    expect(isTimeInAnnotationRange(null, 99)).toBe(true)
  })

  it('rejects a range whose end is not after its start', () => {
    expect(isValidAnnotationRange({ start: 2, end: 4 })).toBe(true)
    expect(isValidAnnotationRange({ start: 4, end: 2 })).toBe(false)
    expect(isValidAnnotationRange({ start: 2, end: 2 })).toBe(false)
    expect(isValidAnnotationRange(null)).toBe(false)
  })

  it('rounds editable seconds to hundredths', () => {
    expect(roundAnnotationTime(2.516)).toBe(2.52)
  })
})
