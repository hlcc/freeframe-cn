import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, fireEvent } from '@testing-library/react'
import { ProgressBar } from '../progress-bar'
import { useReviewStore } from '@/stores/review-store'

describe('ProgressBar scrubbing', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 200,
      bottom: 4,
      width: 200,
      height: 4,
      x: 0,
      y: 0,
      toJSON() {},
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('seeks on pointerdown, tracks the drag on pointermove, and finalizes on pointerup', () => {
    const onSeek = vi.fn()
    const { getByTestId } = render(<ProgressBar currentTime={0} duration={100} onSeek={onSeek} />)
    const track = getByTestId('progress-bar-track')

    fireEvent.pointerDown(track, { pointerId: 1, clientX: 20, isPrimary: true, button: 0 })
    expect(onSeek).toHaveBeenLastCalledWith(10) // 20/200 * 100

    fireEvent.pointerMove(track, { pointerId: 1, clientX: 60 })
    expect(onSeek).toHaveBeenLastCalledWith(30) // 60/200 * 100

    fireEvent.pointerUp(track, { pointerId: 1, clientX: 100 })
    expect(onSeek).toHaveBeenLastCalledWith(50) // 100/200 * 100
    expect(onSeek).toHaveBeenCalledTimes(3)
  })

  it('ignores a second pointer while dragging, so a two-finger grip cannot hijack the seek', () => {
    const onSeek = vi.fn()
    const { getByTestId } = render(<ProgressBar currentTime={0} duration={100} onSeek={onSeek} />)
    const track = getByTestId('progress-bar-track')

    fireEvent.pointerDown(track, { pointerId: 1, clientX: 20, isPrimary: true, button: 0 })
    onSeek.mockClear()

    // A second finger lifting/moving over the track must not affect the drag.
    fireEvent.pointerMove(track, { pointerId: 2, clientX: 190 })
    expect(onSeek).not.toHaveBeenCalled()
    fireEvent.pointerUp(track, { pointerId: 2, clientX: 190 })
    expect(onSeek).not.toHaveBeenCalled()

    // The original pointer still drives the drag.
    fireEvent.pointerMove(track, { pointerId: 1, clientX: 60 })
    expect(onSeek).toHaveBeenLastCalledWith(30)
  })

  it('ends the drag on pointercancel, so a later move on the page does not keep seeking', () => {
    const onSeek = vi.fn()
    const { getByTestId } = render(<ProgressBar currentTime={0} duration={100} onSeek={onSeek} />)
    const track = getByTestId('progress-bar-track')

    fireEvent.pointerDown(track, { pointerId: 1, clientX: 20, isPrimary: true, button: 0 })
    fireEvent.pointerCancel(track, { pointerId: 1 })
    onSeek.mockClear()

    fireEvent.pointerMove(track, { pointerId: 1, clientX: 150 })
    expect(onSeek).not.toHaveBeenCalled()

    // A fresh pointer can start a new drag afterwards.
    fireEvent.pointerDown(track, { pointerId: 3, clientX: 100, isPrimary: true, button: 0 })
    expect(onSeek).toHaveBeenLastCalledWith(50)
  })

  it('ignores a non-primary pointer (e.g. a second simultaneous touch) on pointerdown', () => {
    const onSeek = vi.fn()
    const { getByTestId } = render(<ProgressBar currentTime={0} duration={100} onSeek={onSeek} />)
    const track = getByTestId('progress-bar-track')

    fireEvent.pointerDown(track, { pointerId: 1, clientX: 20, isPrimary: false, button: 0 })
    expect(onSeek).not.toHaveBeenCalled()
  })

  it('ignores a non-primary-button press (e.g. right-click) on pointerdown', () => {
    const onSeek = vi.fn()
    const { getByTestId } = render(<ProgressBar currentTime={0} duration={100} onSeek={onSeek} />)
    const track = getByTestId('progress-bar-track')

    fireEvent.pointerDown(track, { pointerId: 1, clientX: 20, isPrimary: true, button: 2 })
    expect(onSeek).not.toHaveBeenCalled()
  })

  it('ends the drag on onLostPointerCapture, so the bar is never permanently latched', () => {
    const onSeek = vi.fn()
    const { getByTestId } = render(<ProgressBar currentTime={0} duration={100} onSeek={onSeek} />)
    const track = getByTestId('progress-bar-track')

    fireEvent.pointerDown(track, { pointerId: 1, clientX: 20, isPrimary: true, button: 0 })
    // Capture is lost without a matching pointerup/pointercancel ever reaching
    // the track (e.g. the release genuinely happened somewhere else) — this is
    // the only remaining way to end the drag in that case.
    fireEvent(track, new Event('lostpointercapture', { bubbles: true }))
    onSeek.mockClear()

    // The bar must still respond to a fresh press — a stuck latch here would
    // make it permanently dead for the life of the mounted component.
    fireEvent.pointerDown(track, { pointerId: 2, clientX: 100, isPrimary: true, button: 0 })
    expect(onSeek).toHaveBeenLastCalledWith(50)
  })

  it('clamps the hover tooltip to the track bounds during a captured drag past the edge', () => {
    const onSeek = vi.fn()
    const { getByTestId } = render(<ProgressBar currentTime={0} duration={100} onSeek={onSeek} />)
    const track = getByTestId('progress-bar-track')

    fireEvent.pointerDown(track, { pointerId: 1, clientX: 20, isPrimary: true, button: 0 })
    // Pointer capture means this can keep arriving well outside the track's
    // own [0, 200] bounds — the seek is already clamped via getTimeFromEvent,
    // but the floating tooltip has its own, separate positioning.
    fireEvent.pointerMove(track, { pointerId: 1, clientX: -300 })

    const tooltip = getByTestId('progress-bar-hover-tooltip')
    expect(tooltip.style.left).toBe('0px')

    fireEvent.pointerMove(track, { pointerId: 1, clientX: 500 })
    expect(tooltip.style.left).toBe('200px')
  })
})

describe('ProgressBar annotation range handles', () => {
  beforeEach(() => {
    useReviewStore.getState().reset()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 200,
      bottom: 4,
      width: 200,
      height: 4,
      x: 0,
      y: 0,
      toJSON() {},
    })
  })

  afterEach(() => {
    useReviewStore.getState().reset()
    vi.restoreAllMocks()
  })

  it('replaces the playhead thumb with two edge handles per draft range', () => {
    useReviewStore.getState().setDraftAnnotationRanges('owner-a', [
      { start: 20, end: 40 },
      { start: 60, end: 80 },
    ])
    const { getByTestId, queryByTestId, getAllByTestId } = render(
      <ProgressBar currentTime={10} duration={100} onSeek={vi.fn()} />,
    )
    expect(queryByTestId('playhead-thumb')).not.toBeInTheDocument()
    expect(getByTestId('annotation-range-handle-0-start')).toBeInTheDocument()
    expect(getByTestId('annotation-range-handle-0-end')).toBeInTheDocument()
    expect(getByTestId('annotation-range-handle-1-start')).toBeInTheDocument()
    expect(getByTestId('annotation-range-handle-1-end')).toBeInTheDocument()
    expect(getAllByTestId('draft-range-span-0')).toHaveLength(1)
    expect(getAllByTestId('draft-range-span-1')).toHaveLength(1)
  })

  it('suppresses the control-bar hover timecode preview while a range is being edited', () => {
    useReviewStore.getState().setDraftAnnotationRanges('owner-a', [{ start: 20, end: 40 }])
    const { getByTestId, queryByTestId } = render(
      <ProgressBar currentTime={10} duration={100} onSeek={vi.fn()} />,
    )
    fireEvent.pointerMove(getByTestId('progress-bar-track'), { clientX: 100 })
    // The range timecode is shown only in the comment area, not as a hover
    // tooltip over the player control bar.
    expect(queryByTestId('progress-bar-hover-tooltip')).not.toBeInTheDocument()
  })

  it('keeps the normal playhead thumb when no annotation is being edited', () => {
    const { getByTestId, queryByTestId } = render(
      <ProgressBar currentTime={10} duration={100} onSeek={vi.fn()} />,
    )
    expect(getByTestId('playhead-thumb')).toBeInTheDocument()
    expect(queryByTestId('annotation-range-handle-0-start')).not.toBeInTheDocument()
  })

  it('drags the start handle, updates only that edge, and seeks to the dragged edge', () => {
    useReviewStore.getState().setDraftAnnotationRanges('owner-a', [
      { start: 20, end: 40 },
      { start: 60, end: 80 },
    ])
    const onSeek = vi.fn()
    const { getByTestId } = render(
      <ProgressBar currentTime={10} duration={100} onSeek={onSeek} />,
    )
    const startHandle = getByTestId('annotation-range-handle-0-start')

    fireEvent.pointerDown(startHandle, { pointerId: 1, clientX: 40, isPrimary: true, button: 0 })
    expect(onSeek).toHaveBeenLastCalledWith(20)
    fireEvent.pointerMove(startHandle, { pointerId: 1, clientX: 30 })
    expect(onSeek).toHaveBeenLastCalledWith(15)
    fireEvent.pointerUp(startHandle, { pointerId: 1, clientX: 30 })
    expect(useReviewStore.getState().draftAnnotationRanges).toEqual([
      { start: 15, end: 40 },
      { start: 60, end: 80 },
    ])
  })

  it('drags the end handle and clamps it between the start and the clip end', () => {
    useReviewStore.getState().setDraftAnnotationRanges('owner-a', [{ start: 20, end: 40 }])
    const onSeek = vi.fn()
    const { getByTestId } = render(
      <ProgressBar currentTime={10} duration={100} onSeek={onSeek} />,
    )
    const endHandle = getByTestId('annotation-range-handle-0-end')

    fireEvent.pointerDown(endHandle, { pointerId: 1, clientX: 80, isPrimary: true, button: 0 })
    fireEvent.pointerMove(endHandle, { pointerId: 1, clientX: 160 })
    expect(onSeek).toHaveBeenLastCalledWith(80)
    expect(useReviewStore.getState().draftAnnotationRanges?.[0]).toEqual({ start: 20, end: 80 })
    fireEvent.pointerUp(endHandle, { pointerId: 1, clientX: 160 })

    // Past the end of the clip: clamped to duration.
    fireEvent.pointerDown(endHandle, { pointerId: 2, clientX: 160, isPrimary: true, button: 0 })
    fireEvent.pointerMove(endHandle, { pointerId: 2, clientX: 400 })
    expect(useReviewStore.getState().draftAnnotationRanges?.[0]).toEqual({ start: 20, end: 100 })
    fireEvent.pointerUp(endHandle, { pointerId: 2, clientX: 400 })
  })

  it('a second pointer cannot hijack the range-handle drag', () => {
    useReviewStore.getState().setDraftAnnotationRanges('owner-a', [{ start: 20, end: 40 }])
    const { getByTestId } = render(
      <ProgressBar currentTime={10} duration={100} onSeek={vi.fn()} />,
    )
    const startHandle = getByTestId('annotation-range-handle-0-start')
    fireEvent.pointerDown(startHandle, { pointerId: 1, clientX: 40, isPrimary: true, button: 0 })
    fireEvent.pointerMove(startHandle, { pointerId: 2, clientX: 120 })
    expect(useReviewStore.getState().draftAnnotationRanges?.[0]).toEqual({ start: 20, end: 40 })
    fireEvent.pointerMove(startHandle, { pointerId: 1, clientX: 30 })
    expect(useReviewStore.getState().draftAnnotationRanges?.[0]).toEqual({ start: 15, end: 40 })
  })

  it('nudges a handle with the arrow keys', () => {
    useReviewStore.getState().setDraftAnnotationRanges('owner-a', [{ start: 20, end: 40 }])
    const onSeek = vi.fn()
    const { getByTestId } = render(
      <ProgressBar currentTime={10} duration={100} onSeek={onSeek} />,
    )
    const endHandle = getByTestId('annotation-range-handle-0-end')
    fireEvent.keyDown(endHandle, { key: 'ArrowRight' })
    expect(useReviewStore.getState().draftAnnotationRanges?.[0].end).toBeCloseTo(40.1)
    fireEvent.keyDown(endHandle, { key: 'ArrowLeft', shiftKey: true })
    expect(useReviewStore.getState().draftAnnotationRanges?.[0].end).toBeCloseTo(39.1)
    expect(onSeek).toHaveBeenLastCalledWith(39.1)
  })

  it('draws one timeline span per range of a multi-range annotation comment', () => {
    const comment = {
      id: 'c1',
      timecode_start: 2,
      timecode_end: 10,
      resolved: false,
      annotation: { ranges: [{ start: 2, end: 4 }, { start: 8, end: 10 }] },
    } as never
    const { getAllByTestId } = render(
      <ProgressBar currentTime={0} duration={100} comments={[comment]} onSeek={vi.fn()} />,
    )
    expect(getAllByTestId('comment-range-span')).toHaveLength(2)
  })

  it('shows handles for a focused, editable saved annotation comment and saves the dragged range', () => {
    useReviewStore.setState({ focusedCommentId: 'c1' })
    const comment = {
      id: 'c1',
      author_id: 'u1',
      resolved: false,
      timecode_start: 20,
      timecode_end: 40,
      annotation: { id: 'a1', comment_id: 'c1', drawing_data: { objects: [] }, ranges: [{ start: 20, end: 40 }] },
    } as never
    const onSeek = vi.fn()
    const onChange = vi.fn()
    const { getByTestId, queryByTestId } = render(
      <ProgressBar
        currentTime={20}
        duration={100}
        comments={[comment]}
        onSeek={onSeek}
        canEditAnnotation={() => true}
        onAnnotationRangesChange={onChange}
      />,
    )
    expect(queryByTestId('playhead-thumb')).not.toBeInTheDocument()
    const endHandle = getByTestId('annotation-range-handle-0-end')
    expect(getByTestId('annotation-range-handle-0-start')).toBeInTheDocument()

    fireEvent.pointerDown(endHandle, { pointerId: 1, clientX: 80, isPrimary: true, button: 0 })
    fireEvent.pointerMove(endHandle, { pointerId: 1, clientX: 120 })
    expect(onChange).toHaveBeenLastCalledWith(
      'c1',
      [{ start: 20, end: 60 }],
      false,
    )
    fireEvent.pointerUp(endHandle, { pointerId: 1, clientX: 120 })
    expect(onChange).toHaveBeenLastCalledWith(
      'c1',
      [{ start: 20, end: 60 }],
      true,
    )
    expect(onSeek).toHaveBeenLastCalledWith(60)
  })

  it('keeps the plain playhead bar for a saved annotation the viewer cannot edit', () => {
    useReviewStore.setState({ focusedCommentId: 'c1' })
    const comment = {
      id: 'c1', author_id: 'u1', resolved: false, timecode_start: 20, timecode_end: 40,
      annotation: { id: 'a1', comment_id: 'c1', drawing_data: { objects: [] }, ranges: [{ start: 20, end: 40 }] },
    } as never
    const { getByTestId, queryByTestId } = render(
      <ProgressBar
        currentTime={20}
        duration={100}
        comments={[comment]}
        onSeek={vi.fn()}
        canEditAnnotation={() => false}
        onAnnotationRangesChange={vi.fn()}
      />,
    )
    expect(getByTestId('playhead-thumb')).toBeInTheDocument()
    expect(queryByTestId('annotation-range-handle-0-start')).not.toBeInTheDocument()
  })

  it('does not offer range handles when the focused comment has no annotation', () => {
    useReviewStore.setState({ focusedCommentId: 'c2' })
    const comment = {
      id: 'c2', author_id: 'u1', resolved: false, timecode_start: 20, timecode_end: null,
    } as never
    const { getByTestId, queryByTestId } = render(
      <ProgressBar
        currentTime={20}
        duration={100}
        comments={[comment]}
        onSeek={vi.fn()}
        canEditAnnotation={() => true}
        onAnnotationRangesChange={vi.fn()}
      />,
    )
    expect(getByTestId('playhead-thumb')).toBeInTheDocument()
    expect(queryByTestId('annotation-range-handle-0-start')).not.toBeInTheDocument()
  })

})
