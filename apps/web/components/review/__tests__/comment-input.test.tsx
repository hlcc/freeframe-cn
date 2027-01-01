import { describe, expect, it, vi, beforeEach } from 'vitest'
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { useReviewStore } from '@/stores/review-store'
import { isTimeInAnnotationRanges } from '@/lib/annotation-time'

// CommentInput calls useReview() unconditionally; mirror the minimal shape
// used by compare-overlay.test.tsx (only pauseVideo is read on submit path).
vi.mock('../review-provider', () => ({
  useReview: () => ({ pauseVideo: vi.fn(), registerPauseHandler: vi.fn() }),
}))

import { CommentInput } from '../comment-input'

beforeEach(() => {
  useReviewStore.getState().reset()
})

async function typeAndSubmit(text: string) {
  const textarea = screen.getByPlaceholderText('Leave your comment...')
  fireEvent.change(textarea, { target: { value: text } })
  fireEvent.keyDown(textarea, { key: 'Enter' })
  await waitFor(() => expect(textarea).toHaveValue(''))
}

describe('CommentInput timecode at playhead 0', () => {
  it('submits timecode 0 (not undefined) when attached and the playhead is at 0:00', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        playheadTimeOverride={0}
        onSubmit={onSubmit}
      />,
    )
    // Badge shows the promised timecode while composing.
    expect(screen.getByText('00:00:00:00')).toBeInTheDocument()

    await typeAndSubmit('remove kite')

    expect(onSubmit).toHaveBeenCalledTimes(1)
    const [body, timecodeStart] = onSubmit.mock.calls[0]
    expect(body).toBe('remove kite')
    expect(timecodeStart).toBe(0)
    expect(timecodeStart).not.toBeUndefined()
  })

  it('submits the real timecode when attached and the playhead is non-zero', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        playheadTimeOverride={26}
        onSubmit={onSubmit}
      />,
    )
    await typeAndSubmit('looks good')
    expect(onSubmit.mock.calls[0][1]).toBe(26)
  })

  it('omits the timecode when detached (no drawing)', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        playheadTimeOverride={12}
        onSubmit={onSubmit}
      />,
    )
    fireEvent.click(screen.getByTitle('Detach timecode'))
    await typeAndSubmit('no timecode please')
    expect(onSubmit.mock.calls[0][1]).toBeUndefined()
  })

  it('reads the playhead from the store when playheadTimeOverride is omitted (normal reviewer path)', async () => {
    useReviewStore.getState().setPlayheadTime(26)
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <CommentInput assetId="a1" projectId="p1" assetType="video" onSubmit={onSubmit} />,
    )
    await typeAndSubmit('from store playhead')
    expect(onSubmit.mock.calls[0][1]).toBe(26)
  })

  it('never attaches a timecode for image assets, even at a non-zero playhead', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="image"
        playheadTimeOverride={5}
        onSubmit={onSubmit}
      />,
    )
    await typeAndSubmit('nice crop')
    expect(onSubmit.mock.calls[0][1]).toBeUndefined()
  })
})

describe('CommentInput compare drawing props (annotationActive / onToggleAnnotation)', () => {
  it('routes the pencil through onToggleAnnotation, not the global drawing toggle', () => {
    const onToggle = vi.fn()
    render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        onSubmit={vi.fn()}
        annotationActive={false}
        onToggleAnnotation={onToggle}
      />,
    )
    fireEvent.click(screen.getByTitle('Draw annotation'))
    expect(onToggle).toHaveBeenCalledTimes(1)
    // The global store flag is left untouched — the parent owns drawing state.
    expect(useReviewStore.getState().isDrawingMode).toBe(false)
  })

  it('shows the drawing toolbar (not the pencil) when annotationActive is true', () => {
    render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        onSubmit={vi.fn()}
        annotationActive
        onToggleAnnotation={vi.fn()}
      />,
    )
    expect(screen.getByTitle('Exit drawing')).toBeInTheDocument()
    expect(screen.queryByTitle('Draw annotation')).not.toBeInTheDocument()
  })

  it('an INACTIVE pane never attaches the shared pending drawing (no cross-pane leak)', async () => {
    // A drawing from the other pane sits in the shared store...
    useReviewStore.getState().setPendingAnnotation({ objects: [{ type: 'path' }] })
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        playheadTimeOverride={4}
        onSubmit={onSubmit}
        annotationActive={false}
        onToggleAnnotation={vi.fn()}
      />,
    )
    await typeAndSubmit('just text on this side')
    // ...but this inactive pane must not pick it up: annotationData stays undefined.
    expect(onSubmit.mock.calls[0][3]).toBeUndefined()
  })

  it('the ACTIVE pane attaches the pending drawing on submit', async () => {
    const drawing = { objects: [{ type: 'path' }] }
    useReviewStore.getState().setPendingAnnotation(drawing)
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        playheadTimeOverride={4}
        onSubmit={onSubmit}
        annotationActive
        onToggleAnnotation={vi.fn()}
      />,
    )
    await typeAndSubmit('see my markup')
    expect(onSubmit.mock.calls[0][3]).toEqual(drawing)
  })

  it('an INACTIVE pane submit leaves the shared drawing state intact (other pane keeps drawing)', async () => {
    // The other pane is mid-draw: global drawing mode on, a drawing pending.
    useReviewStore.getState().setIsDrawingMode(true)
    useReviewStore.getState().setPendingAnnotation({ objects: [{ type: 'path' }] })
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        playheadTimeOverride={4}
        onSubmit={onSubmit}
        annotationActive={false}
        onToggleAnnotation={vi.fn()}
      />,
    )
    await typeAndSubmit('text on the other side')
    // Submitting on the inactive pane must NOT wipe the active pane's drawing/state.
    expect(useReviewStore.getState().isDrawingMode).toBe(true)
    expect(useReviewStore.getState().pendingAnnotation).toEqual({ objects: [{ type: 'path' }] })
  })

  it('an INACTIVE pane does not highlight its pencil from the other pane’s pending drawing', () => {
    useReviewStore.getState().setPendingAnnotation({ objects: [{ type: 'path' }] })
    render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        onSubmit={vi.fn()}
        annotationActive={false}
        onToggleAnnotation={vi.fn()}
      />,
    )
    expect(screen.getByTitle('Draw annotation').className).not.toContain('text-accent')
  })
})

describe('CommentInput iOS auto-zoom guard', () => {
  it('sizes the textarea at the 16px iOS zoom threshold, and reverts to compact only under a real hover/pointer query — never a viewport-width breakpoint', () => {
    render(<CommentInput assetId="a1" projectId="p1" assetType="video" onSubmit={vi.fn()} />)
    const textarea = screen.getByPlaceholderText('Leave your comment...')
    expect(textarea.className).toContain('text-[16px]')
    // A `md:` (or any other width) breakpoint here would still trigger Safari's
    // auto-zoom on a landscape phone, which is wider than the breakpoint.
    expect(textarea.className).not.toMatch(/\bmd:text-/)
    expect(textarea.className).toContain('[@media(hover:hover)]:text-[13px]')
  })
})

describe('CommentInput visibility toggle', () => {
  it('offers Public / Internal by default and submits the chosen visibility', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(<CommentInput assetId="a1" projectId="p1" assetType="video" onSubmit={onSubmit} />)

    fireEvent.click(screen.getByRole('button', { name: 'Public' }))
    fireEvent.click(screen.getByRole('button', { name: 'Internal' }))
    await typeAndSubmit('team only')

    expect(onSubmit.mock.calls[0][5]).toBe('internal')
  })

  it('shows no toggle and always submits public when allowInternal is false', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <CommentInput assetId="a1" projectId="p1" assetType="video" allowInternal={false} onSubmit={onSubmit} />,
    )

    expect(screen.queryByRole('button', { name: 'Public' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Internal' })).toBeNull()
    await typeAndSubmit('from a share link')

    expect(onSubmit.mock.calls[0][5]).toBe('public')
  })
})

describe('CommentInput annotation ranges', () => {
  function renderDrawing(
    playhead: number,
    onSubmit = vi.fn().mockResolvedValue(undefined),
    onToggleAnnotation = vi.fn(),
  ) {
    useReviewStore.getState().setPendingAnnotation({ objects: [{ type: 'path' }] })
    const view = render(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        onSubmit={onSubmit}
        playheadTimeOverride={playhead}
        annotationActive
        onToggleAnnotation={onToggleAnnotation}
      />,
    )
    return { ...view, onSubmit }
  }

  it('defaults a drawing at 2s to one 2–4s range shown inside the input box and submits it', async () => {
    const { onSubmit } = renderDrawing(2)
    const textarea = screen.getByPlaceholderText('Leave your comment...')
    const summary = screen.getByTestId('annotation-range-summary')
    // The range timecode lives inside the input row itself (next to the
    // placeholder), not as a separate block above the input.
    expect(textarea.parentElement).toContainElement(summary)
    expect(screen.queryByTestId('annotation-range-chips')).not.toBeInTheDocument()
    expect(screen.queryByText('Annotation range')).not.toBeInTheDocument()

    const pill = screen.getByTestId('annotation-range-pill-0')
    expect(pill.textContent).toBe('00:02 - 00:04')
    // In the input the range timecode replaces the playhead timecode badge.
    expect(screen.queryByText('00:00:02:00')).not.toBeInTheDocument()
    // Display-only: ranges are chosen by the player handles, not by clicking here.
    expect(pill.querySelector('button')).toBeNull()

    // The draft canvas hides outside the range: the store carries it too.
    expect(useReviewStore.getState().draftAnnotationRanges).toEqual([{ start: 2, end: 4 }])

    await typeAndSubmit('circle this')

    expect(onSubmit.mock.calls[0][1]).toBe(2)
    expect(onSubmit.mock.calls[0][2]).toBe(4)
    expect(onSubmit.mock.calls[0][3]).toEqual({ objects: [{ type: 'path' }] })
    expect(onSubmit.mock.calls[0][7]).toEqual([{ start: 2, end: 4 }])
  })

  it('a drawing at 3.875s keeps its own frame inside the draft range (drawing no longer hidden)', async () => {
    renderDrawing(3.875)
    await waitFor(() =>
      expect(useReviewStore.getState().draftAnnotationRanges).toEqual([
        { start: 3.875, end: 5.875 },
      ]),
    )
    expect(
      isTimeInAnnotationRanges(useReviewStore.getState().draftAnnotationRanges, 3.875),
    ).toBe(true)
  })

  it('adds a second, non-contiguous range at the playhead and shows both inside the input', async () => {
    const { onSubmit, rerender } = renderDrawing(2)
    expect(useReviewStore.getState().draftAnnotationRanges).toEqual([{ start: 2, end: 4 }])

    // Move the playhead to 8s (compare panes pass their clock this way) and
    // add another span for the same drawing.
    rerender(
      <CommentInput
        assetId="a1"
        projectId="p1"
        assetType="video"
        onSubmit={onSubmit}
        playheadTimeOverride={8}
        annotationActive
        onToggleAnnotation={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add range' }))
    expect(screen.getByTestId('annotation-range-pill-0').textContent).toBe('00:02 - 00:04')
    expect(screen.getByTestId('annotation-range-pill-1').textContent).toBe('00:08 - 00:10')

    await typeAndSubmit('circle in two places')

    expect(onSubmit.mock.calls[0][1]).toBe(2)
    expect(onSubmit.mock.calls[0][2]).toBe(10)
    expect(onSubmit.mock.calls[0][7]).toEqual([
      { start: 2, end: 4 },
      { start: 8, end: 10 },
    ])
  })

  it('starts an added range after the existing one when the playhead is inside it', () => {
    renderDrawing(2)
    fireEvent.click(screen.getByRole('button', { name: 'Add range' }))
    expect(useReviewStore.getState().draftAnnotationRanges).toEqual([
      { start: 2, end: 4 },
      { start: 4, end: 6 },
    ])
    expect(screen.getByTestId('annotation-range-pill-1').textContent).toBe('00:04 - 00:06')
  })

  it('removes one range from a multi-range drawing but keeps at least one', () => {
    renderDrawing(2)
    fireEvent.click(screen.getByRole('button', { name: 'Add range' }))
    expect(useReviewStore.getState().draftAnnotationRanges).toHaveLength(2)

    fireEvent.click(screen.getByLabelText('Remove annotation range 2'))
    expect(useReviewStore.getState().draftAnnotationRanges).toEqual([{ start: 2, end: 4 }])
    // No remove control for the last remaining span.
    expect(screen.queryByLabelText('Remove annotation range 1')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add range' }))
    fireEvent.click(screen.getByLabelText('Remove annotation range 2'))
    expect(useReviewStore.getState().draftAnnotationRanges).toEqual([{ start: 2, end: 4 }])
  })

  it('uses ranges dragged/set via the store when submitting, updating the in-input timecode live', async () => {
    const { onSubmit } = renderDrawing(2)
    act(() => {
      useReviewStore.getState().updateDraftAnnotationRange(0, 'start', 1)
      useReviewStore.getState().updateDraftAnnotationRange(0, 'end', 5)
    })
    // This is what dragging a timeline handle does: the store update is the
    // single source, and the input's range timecode follows it immediately
    // (before the pointer is released / the comment is submitted).
    expect(screen.getByTestId('annotation-range-time-0').textContent).toBe('00:01 - 00:05')
    await typeAndSubmit('adjusted by handles')

    expect(onSubmit.mock.calls[0][1]).toBe(1)
    expect(onSubmit.mock.calls[0][2]).toBe(5)
    expect(onSubmit.mock.calls[0][7]).toEqual([{ start: 1, end: 5 }])
  })

  it('shows the range timecode as display text; only remove/add are buttons', () => {
    renderDrawing(2)
    const pill = screen.getByTestId('annotation-range-pill-0')
    expect(pill.querySelector('button')).toBeNull()
    expect(screen.getByTestId('annotation-range-time-0').closest('button')).toBeNull()
    expect(screen.queryByTitle('Jump to annotation range start')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Add range' }))
    const second = screen.getByTestId('annotation-range-pill-1')
    // A multi-range pill's only button is its remove control; the timecode
    // itself is plain text.
    expect(second.querySelectorAll('button')).toHaveLength(1)
    expect(second.querySelector('button')?.getAttribute('aria-label')).toBe('Remove annotation range 2')
    expect(screen.getByTestId('annotation-range-time-1').closest('button')).toBeNull()
  })

  it('a plain text comment has no range timecode and still submits no end time', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    render(
      <CommentInput assetId="a1" projectId="p1" assetType="video" onSubmit={onSubmit} playheadTimeOverride={2} />,
    )
    expect(screen.queryByTestId('annotation-range-summary')).not.toBeInTheDocument()
    // Without an annotation the input keeps its existing playhead timecode badge.
    expect(screen.getByText('00:00:02:00')).toBeInTheDocument()
    await typeAndSubmit('just text')
    expect(onSubmit.mock.calls[0][1]).toBe(2)
    expect(onSubmit.mock.calls[0][2]).toBeUndefined()
    expect(onSubmit.mock.calls[0][7]).toBeUndefined()
  })
})
