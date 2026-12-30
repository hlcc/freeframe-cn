import { describe, it, expect, beforeEach } from 'vitest'
import { useReviewStore } from '../review-store'

describe('Review store', () => {
  beforeEach(() => {
    useReviewStore.getState().reset()
  })

  it('has correct initial state', () => {
    const state = useReviewStore.getState()
    expect(state.currentAsset).toBeNull()
    expect(state.currentVersion).toBeNull()
    expect(state.playheadTime).toBe(0)
    expect(state.isDrawingMode).toBe(false)
    expect(state.drawingTool).toBe('pen')
    expect(state.drawingColor).toBe('#FF3B30')
    expect(state.brushSize).toBe(4)
  })

  it('setPlayheadTime updates playhead time', () => {
    useReviewStore.getState().setPlayheadTime(42.5)
    expect(useReviewStore.getState().playheadTime).toBe(42.5)
  })

  it('toggleDrawingMode toggles the drawing mode', () => {
    expect(useReviewStore.getState().isDrawingMode).toBe(false)
    useReviewStore.getState().toggleDrawingMode()
    expect(useReviewStore.getState().isDrawingMode).toBe(true)
    useReviewStore.getState().toggleDrawingMode()
    expect(useReviewStore.getState().isDrawingMode).toBe(false)
  })

  it('setDrawingTool changes the drawing tool', () => {
    useReviewStore.getState().setDrawingTool('rectangle')
    expect(useReviewStore.getState().drawingTool).toBe('rectangle')
    useReviewStore.getState().setDrawingTool('arrow')
    expect(useReviewStore.getState().drawingTool).toBe('arrow')
  })

  it('setDrawingColor changes the drawing color', () => {
    useReviewStore.getState().setDrawingColor('#00FF00')
    expect(useReviewStore.getState().drawingColor).toBe('#00FF00')
  })

  it('setBrushSize changes the brush size', () => {
    useReviewStore.getState().setBrushSize(10)
    expect(useReviewStore.getState().brushSize).toBe(10)
  })

  it('reset returns all state to initial values', () => {
    useReviewStore.getState().setPlayheadTime(100)
    useReviewStore.getState().toggleDrawingMode()
    useReviewStore.getState().setDrawingTool('rectangle')
    useReviewStore.getState().setDrawingColor('#0000FF')
    useReviewStore.getState().setBrushSize(20)

    useReviewStore.getState().reset()

    const state = useReviewStore.getState()
    expect(state.playheadTime).toBe(0)
    expect(state.isDrawingMode).toBe(false)
    expect(state.drawingTool).toBe('pen')
    expect(state.drawingColor).toBe('#FF3B30')
    expect(state.brushSize).toBe(4)
  })

  it('setCurrentVersion clears activeAnnotation and focusedCommentId on version change', () => {
    const v1 = { id: 'v1', version_number: 1 } as any
    const v2 = { id: 'v2', version_number: 2 } as any

    useReviewStore.getState().setCurrentVersion(v1)
    useReviewStore.getState().setActiveAnnotation({ strokes: [] })
    useReviewStore.getState().setFocusedCommentId('c1')

    useReviewStore.getState().setCurrentVersion(v2)

    const state = useReviewStore.getState()
    expect(state.currentVersion).toEqual(v2)
    expect(state.activeAnnotation).toBeNull()
    expect(state.focusedCommentId).toBeNull()
  })

  it('setCurrentVersion does not clear activeAnnotation on initial set or same version re-selection', () => {
    const v1 = { id: 'v1', version_number: 1 } as any

    useReviewStore.getState().setCurrentVersion(v1)
    useReviewStore.getState().setActiveAnnotation({ strokes: [] })
    useReviewStore.getState().setFocusedCommentId('c1')

    useReviewStore.getState().setCurrentVersion(v1)

    const state = useReviewStore.getState()
    expect(state.currentVersion).toEqual(v1)
    expect(state.activeAnnotation).toEqual({ strokes: [] })
    expect(state.focusedCommentId).toBe('c1')
  })
  it('keeps the active annotation time range beside the drawing, and clears both on a version change', () => {
    const v1 = { id: 'v1', version_number: 1 } as any
    const v2 = { id: 'v2', version_number: 2 } as any
    const drawing = { objects: [] }

    useReviewStore.getState().setCurrentVersion(v1)
    useReviewStore.getState().setActiveAnnotation(drawing, { start: 2, end: 4 })
    expect(useReviewStore.getState().activeAnnotationRange).toEqual({ start: 2, end: 4 })

    useReviewStore.getState().setCurrentVersion(v2)
    expect(useReviewStore.getState().activeAnnotation).toBeNull()
    expect(useReviewStore.getState().activeAnnotationRange).toBeNull()
  })

  it('a later untimed annotation drops the previous range', () => {
    useReviewStore.getState().setActiveAnnotation({ objects: [] }, { start: 2, end: 4 })
    useReviewStore.getState().setActiveAnnotation({ objects: [{}] })
    expect(useReviewStore.getState().activeAnnotationRange).toBeNull()
    useReviewStore.getState().setActiveAnnotation(null)
    expect(useReviewStore.getState().activeAnnotation).toBeNull()
    expect(useReviewStore.getState().activeAnnotationRange).toBeNull()
  })

  it('holds the draft annotation range separately from the shown annotation', () => {
    useReviewStore.getState().setDraftAnnotationRange({ start: 2, end: 4 })
    expect(useReviewStore.getState().draftAnnotationRange).toEqual({ start: 2, end: 4 })
    expect(useReviewStore.getState().activeAnnotationRange).toBeNull()
    useReviewStore.getState().reset()
    expect(useReviewStore.getState().draftAnnotationRange).toBeNull()
  })

})
