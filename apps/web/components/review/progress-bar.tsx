'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Hls from 'hls.js'
import { cn, formatTimecode } from '@/lib/utils'
import {
  MIN_ANNOTATION_RANGE_SECONDS,
  annotationRangesFor,
  type AnnotationTimeRange,
} from '@/lib/annotation-time'
import { useReviewStore } from '@/stores/review-store'
import type { Comment } from '@/types'
import { Avatar } from '@/components/shared/avatar'
import { useT } from '@/i18n'

// ─── Avatar helpers ───────────────────────────────────────────────────────────

const AVATAR_COLORS = [
  '#E67E22', '#E74C3C', '#9B59B6', '#3498DB', '#1ABC9C',
  '#2ECC71', '#F39C12', '#D35400', '#8E44AD', '#2980B9',
]

export function getAvatarColor(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length]
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface ProgressBarProps {
  currentTime: number
  duration: number
  buffered?: number
  comments?: Comment[]
  videoRef?: React.RefObject<HTMLVideoElement | null>
  streamUrl?: string | null
  onSeek: (time: number) => void
  className?: string
  /**
   * Edit the visible ranges of an already-saved annotation comment through the
   * same two handles used while authoring. Omitted on surfaces where the viewer
   * may not edit ranges (share links).
   */
  canEditAnnotation?: (comment: Comment) => boolean
  /** Live (commit=false) and committed (commit=true) range changes for that comment. */
  onAnnotationRangesChange?: (
    commentId: string,
    ranges: AnnotationTimeRange[],
    commit: boolean,
  ) => void
}

// ─── Frame Preview Hook ───────────────────────────────────────────────────────

function useFramePreview(streamUrl: string | null | undefined) {
  const previewVideoRef = useRef<HTMLVideoElement | null>(null)
  const previewHlsRef = useRef<Hls | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const seekResolveRef = useRef<(() => void) | null>(null)
  const readyRef = useRef(false)
  const [previewImage, setPreviewImage] = useState<string | null>(null)

  // Initialize hidden preview video + HLS
  useEffect(() => {
    if (!streamUrl) return

    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.crossOrigin = 'anonymous'
    video.style.display = 'none'
    document.body.appendChild(video)
    previewVideoRef.current = video

    const canvas = document.createElement('canvas')
    canvas.width = 160
    canvas.height = 90
    canvasRef.current = canvas

    const isHls = streamUrl.includes('.m3u8')

    const onReady = () => {
      readyRef.current = true
    }

    video.addEventListener('loadeddata', onReady)

    video.addEventListener('seeked', () => {
      // Capture frame
      try {
        const ctx = canvas.getContext('2d')
        if (ctx && video.videoWidth > 0) {
          const aspectRatio = video.videoWidth / video.videoHeight
          const w = 160
          const h = Math.round(w / aspectRatio)
          canvas.width = w
          canvas.height = h
          ctx.drawImage(video, 0, 0, w, h)
          setPreviewImage(canvas.toDataURL('image/jpeg', 0.7))
        }
      } catch {
        // CORS — silently fail
      }
      seekResolveRef.current?.()
      seekResolveRef.current = null
    })

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: false,
        maxBufferLength: 1,
        maxMaxBufferLength: 2,
        maxBufferSize: 0.5 * 1024 * 1024, // 500KB — minimal buffering
      })
      previewHlsRef.current = hls
      hls.loadSource(streamUrl)
      hls.attachMedia(video)
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = streamUrl
    } else {
      video.src = streamUrl
    }

    return () => {
      readyRef.current = false
      if (previewHlsRef.current) {
        previewHlsRef.current.destroy()
        previewHlsRef.current = null
      }
      video.removeEventListener('loadeddata', onReady)
      video.src = ''
      video.remove()
      previewVideoRef.current = null
      canvasRef.current = null
      setPreviewImage(null)
    }
  }, [streamUrl])

  const seekPreview = useCallback((time: number) => {
    const video = previewVideoRef.current
    if (!video || !readyRef.current) return
    // Debounce: if already seeking, skip
    if (seekResolveRef.current) return
    seekResolveRef.current = () => {}
    video.currentTime = Math.max(0, time)
  }, [])

  const clearPreview = useCallback(() => {
    setPreviewImage(null)
  }, [])

  return { previewImage, seekPreview, clearPreview }
}

// ─── Comment Marker ──────────────────────────────────────────────────────────

interface CommentMarkerProps {
  comment: Comment
  index: number
  leftPercent: number
  authorName: string
  color: string
  isHovered: boolean
  isFocused: boolean
  onHover: () => void
  onLeave: () => void
  onSeek: (time: number) => void
}

function CommentMarker({
  comment,
  index,
  leftPercent,
  authorName,
  color,
  isHovered,
  isFocused,
  onHover,
  onLeave,
  onSeek,
}: CommentMarkerProps) {
  const markerRef = useRef<HTMLDivElement>(null)
  const setFocusedCommentId = useReviewStore((s) => s.setFocusedCommentId)
  const setActiveAnnotation = useReviewStore((s) => s.setActiveAnnotation)
  const seekTo = useReviewStore((s) => s.seekTo)
  const [tooltipPos, setTooltipPos] = useState<{ left: number; top: number } | null>(null)

  // Recalculate tooltip position when hovered to avoid viewport clipping
  useEffect(() => {
    if (!isHovered || !markerRef.current) {
      setTooltipPos(null)
      return
    }
    const rect = markerRef.current.getBoundingClientRect()
    const tooltipWidth = 240
    let left = rect.left + rect.width / 2 - tooltipWidth / 2
    if (left < 8) left = 8
    if (left + tooltipWidth > window.innerWidth - 8) left = window.innerWidth - 8 - tooltipWidth
    setTooltipPos({ left, top: rect.top - 8 })
  }, [isHovered])

  const handleClick = useCallback(() => {
    if (comment.timecode_start !== null) {
      seekTo(comment.timecode_start, true)
    }
    setFocusedCommentId(comment.id)
    if ((comment as any).annotation?.drawing_data) {
      setActiveAnnotation((comment as any).annotation.drawing_data, annotationRangesFor(comment as any))
    } else {
      setActiveAnnotation(null)
    }
  }, [comment, seekTo, setFocusedCommentId, setActiveAnnotation])

  return (
    <div
      ref={markerRef}
      className="absolute top-0 -translate-x-1/2 cursor-pointer pointer-events-auto"
      style={{ left: `${leftPercent}%` }}
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
      onClick={handleClick}
    >
      {/* Avatar dot */}
      <Avatar
        src={comment.author?.avatar_url}
        name={authorName}
        color={comment.author?.avatar_color}
        className={cn(
          'w-5 h-5 text-[9px] font-bold text-white shadow-md border-2 transition-transform hover:scale-110',
          isFocused ? 'border-accent scale-125 ring-2 ring-accent/40' : 'border-bg-primary',
        )}
        style={{ backgroundColor: color }}
      />

      {/* Tooltip — portaled to document.body to escape all overflow */}
      {isHovered && tooltipPos && createPortal(
        <div
          style={{
            position: 'fixed',
            left: tooltipPos.left,
            top: tooltipPos.top,
            width: 240,
            transform: 'translateY(-100%)',
            zIndex: 9999,
            pointerEvents: 'none',
          }}
        >
          <div className="bg-[#1e1e22] border border-white/10 rounded-lg shadow-2xl p-3">
            <div className="flex items-center gap-2 mb-1.5">
              <Avatar
                src={comment.author?.avatar_url}
                name={authorName}
                color={comment.author?.avatar_color}
                className="w-5 h-5 text-[9px] font-bold text-white"
                style={{ backgroundColor: color }}
              />
              <span className="text-xs font-medium text-white truncate">{authorName}</span>
              {comment.timecode_start !== null && (
                <span className="ml-auto text-[10px] font-mono text-indigo-400 bg-indigo-500/10 px-1.5 py-0.5 rounded">
                  {formatTimecode(comment.timecode_start)}
                </span>
              )}
            </div>
            <p className="text-xs text-text-secondary line-clamp-2 leading-relaxed">
              {comment.body}
            </p>
          </div>
          {/* Arrow */}
          <div className="flex justify-center">
            <div className="w-2 h-2 bg-[#1e1e22] border-b border-r border-white/10 rotate-45 -mt-1" />
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}

// ─── Component ────────────────────────────────────────────────────────────────

export function ProgressBar({
  currentTime,
  duration,
  buffered = 0,
  comments = [],
  streamUrl,
  onSeek,
  className,
  canEditAnnotation,
  onAnnotationRangesChange,
}: ProgressBarProps) {
  const t = useT()
  const trackRef = useRef<HTMLDivElement>(null)
  const activePointerIdRef = useRef<number | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [hoverTime, setHoverTime] = useState<number | null>(null)
  const [hoverX, setHoverX] = useState(0)
  const [hoveredCommentId, setHoveredCommentId] = useState<string | null>(null)
  const focusedCommentId = useReviewStore((s) => s.focusedCommentId)
  const draftAnnotationRanges = useReviewStore((s) => s.draftAnnotationRanges)
  const updateDraftAnnotationRange = useReviewStore((s) => s.updateDraftAnnotationRange)
  const [activeRangeHandle, setActiveRangeHandle] = useState<{
    index: number
    edge: 'start' | 'end'
  } | null>(null)
  const rangeDragRef = useRef<{
    pointerId: number
    index: number
    edge: 'start' | 'end'
  } | null>(null)

  // Handles serve two states: a draft being authored (owned by CommentInput's
  // store draft) or a saved annotation comment that is currently focused and
  // editable (the viewer's own comment, or a moderator's). Draft wins while the
  // composer is active. A viewer who cannot edit gets the plain playhead bar.
  const focusedComment = focusedCommentId
    ? comments.find((c) => c.id === focusedCommentId)
    : undefined
  const draftRangeEditing = !!draftAnnotationRanges && draftAnnotationRanges.length > 0
  const selectedComment =
    !draftRangeEditing &&
    focusedComment &&
    (focusedComment as any).annotation &&
    canEditAnnotation?.(focusedComment) &&
    onAnnotationRangesChange
      ? focusedComment
      : null
  const selectedRanges = React.useMemo(
    () => (selectedComment ? annotationRangesFor(selectedComment as any) : []),
    [selectedComment],
  )
  const selectedRangeEditing = !!selectedComment && selectedRanges.length > 0
  const handleRanges = React.useMemo<AnnotationTimeRange[]>(
    () =>
      draftRangeEditing
        ? draftAnnotationRanges ?? []
        : selectedRangeEditing
          ? selectedRanges
          : [],
    [draftRangeEditing, draftAnnotationRanges, selectedRangeEditing, selectedRanges],
  )
  const rangeEditing = handleRanges.length > 0 && duration > 0

  const { previewImage, seekPreview, clearPreview } = useFramePreview(streamUrl)

  const timeToPercent = useCallback(
    (time: number): number => {
      if (!duration) return 0
      return Math.max(0, Math.min(100, (time / duration) * 100))
    },
    [duration],
  )

  const getTimeFromEvent = useCallback(
    (clientX: number): number => {
      const track = trackRef.current
      if (!track || !duration) return 0
      const rect = track.getBoundingClientRect()
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
      return ratio * duration
    },
    [duration],
  )

  // ─── Draft annotation range handles ────────────────────────────────────────
  // While an annotation is being authored, the single playhead thumb gives way
  // to two handles per range: one sets its start, one sets its end. Dragging a
  // handle also seeks to that edge so the frame under it is previewed.
  const clampRangeEdge = useCallback(
    (
      time: number,
      index: number,
      edge: 'start' | 'end',
      range: AnnotationTimeRange | undefined = handleRanges[index],
    ): number => {
      const bounded = Math.max(0, Math.min(duration, time))
      if (!range) return bounded
      if (edge === 'start') {
        return Math.max(0, Math.min(bounded, range.end - MIN_ANNOTATION_RANGE_SECONDS))
      }
      return Math.min(duration, Math.max(bounded, range.start + MIN_ANNOTATION_RANGE_SECONDS))
    },
    [handleRanges, duration],
  )

  // Route one handle change to whichever state owns the handles: the authoring
  // draft in the store, or a saved comment's ranges through the parent callback.
  const updateHandleRanges = useCallback(
    (index: number, edge: 'start' | 'end', time: number, commit: boolean) => {
      if (draftRangeEditing) {
        updateDraftAnnotationRange(index, edge, time)
        return
      }
      if (selectedRangeEditing && selectedComment && onAnnotationRangesChange) {
        const current = handleRanges[index]
        if (!current) return
        const rounded = Math.round(time * 100) / 100
        const next =
          edge === 'start'
            ? {
                start: Math.max(
                  0,
                  Math.min(rounded, current.end - MIN_ANNOTATION_RANGE_SECONDS),
                ),
                end: current.end,
              }
            : {
                start: current.start,
                end: Math.max(rounded, current.start + MIN_ANNOTATION_RANGE_SECONDS),
              }
        onAnnotationRangesChange(
          selectedComment.id,
          handleRanges.map((range, i) => (i === index ? next : range)),
          commit,
        )
      }
    },
    [
      draftRangeEditing,
      selectedRangeEditing,
      selectedComment,
      onAnnotationRangesChange,
      handleRanges,
      updateDraftAnnotationRange,
    ],
  )

  const beginRangeDrag = useCallback(
    (
      e: React.PointerEvent<HTMLButtonElement>,
      index: number,
      edge: 'start' | 'end',
    ) => {
      if (!e.isPrimary || e.button !== 0) return
      // Keep the track's seek drag from also claiming this pointer.
      e.stopPropagation()
      e.preventDefault()
      rangeDragRef.current = { pointerId: e.pointerId, index, edge }
      setActiveRangeHandle({ index, edge })
      e.currentTarget.setPointerCapture?.(e.pointerId)
      const range = handleRanges[index]
      if (range) onSeek(edge === 'start' ? range.start : range.end)
    },
    [handleRanges, onSeek],
  )

  const moveRangeDrag = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const drag = rangeDragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      e.stopPropagation()
      const time = clampRangeEdge(getTimeFromEvent(e.clientX), drag.index, drag.edge)
      updateHandleRanges(drag.index, drag.edge, time, false)
      onSeek(time)
    },
    [clampRangeEdge, getTimeFromEvent, onSeek, updateHandleRanges],
  )

  const endRangeDrag = useCallback((pointerId?: number) => {
    const drag = rangeDragRef.current
    if (!drag || (pointerId !== undefined && drag.pointerId !== pointerId)) return
    rangeDragRef.current = null
    setActiveRangeHandle(null)
  }, [])

  const handleRangePointerUp = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      const drag = rangeDragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      e.stopPropagation()
      const time = clampRangeEdge(getTimeFromEvent(e.clientX), drag.index, drag.edge)
      updateHandleRanges(drag.index, drag.edge, time, true)
      onSeek(time)
      endRangeDrag(e.pointerId)
    },
    [clampRangeEdge, endRangeDrag, getTimeFromEvent, onSeek, updateHandleRanges],
  )

  const nudgeRangeHandle = useCallback(
    (
      e: React.KeyboardEvent<HTMLButtonElement>,
      index: number,
      edge: 'start' | 'end',
    ) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      e.stopPropagation()
      const range = handleRanges[index]
      if (!range) return
      const step = e.shiftKey ? 1 : 0.1
      const current = edge === 'start' ? range.start : range.end
      const time = clampRangeEdge(
        current + (e.key === 'ArrowRight' ? step : -step),
        index,
        edge,
      )
      updateHandleRanges(index, edge, time, true)
      onSeek(time)
    },
    [clampRangeEdge, handleRanges, onSeek, updateHandleRanges],
  )

  const endDrag = useCallback(() => {
    activePointerIdRef.current = null
    setIsDragging(false)
    setHoverTime(null)
    clearPreview()
  }, [clearPreview])

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // While dragging, only the pointer that started the drag may drive it —
      // otherwise a second finger (e.g. a two-handed grip) would hijack the seek.
      if (isDragging && e.pointerId !== activePointerIdRef.current) return
      const time = getTimeFromEvent(e.clientX)
      // While a range is being edited the timecode lives in the comment area
      // only: suppress the control bar's hover frame-preview / timecode
      // tooltip. Track-drag seeking (if started) still works, just without it.
      if (rangeEditing) {
        if (isDragging) onSeek(time)
        return
      }
      setHoverTime(time)
      const track = trackRef.current
      if (track) {
        const rect = track.getBoundingClientRect()
        // Clamped to the track's own width — without this, a captured drag
        // (which keeps delivering pointermove past the track's edges) pushes
        // the floating frame-preview/timecode tooltip past the player's own
        // bounds, e.g. off the left edge and over the comment panel, even
        // though the seek itself is already clamped via getTimeFromEvent.
        setHoverX(Math.max(0, Math.min(rect.width, e.clientX - rect.left)))
      }
      if (isDragging) {
        onSeek(time)
      }
      seekPreview(time)
    },
    [isDragging, getTimeFromEvent, onSeek, seekPreview, rangeEditing],
  )

  const handlePointerLeave = useCallback(() => {
    if (!isDragging) {
      setHoverTime(null)
      clearPreview()
    }
  }, [isDragging, clearPreview])

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!e.isPrimary || e.button !== 0) return // ignore a secondary pointer or a non-primary button (e.g. right-click)
      if (activePointerIdRef.current !== null) return // a drag is already in progress
      activePointerIdRef.current = e.pointerId
      // Pointer capture keeps this element receiving move/up/cancel for this
      // pointer even once it's dragged outside the track's own bounds, so no
      // window-level listeners are needed for drag-outside-track. Optional
      // chaining: not implemented in jsdom (tests don't cover the capture
      // path itself). Without it, pointerup lands wherever the pointer
      // physically is, not necessarily on the track — so endDrag may not
      // fire there and the drag then only ends via onLostPointerCapture,
      // which a browser without capture support also won't fire. On a real
      // browser (every one that matters for this fix) capture is always
      // available, so this only matters for the test environment.
      e.currentTarget.setPointerCapture?.(e.pointerId)
      setIsDragging(true)
      onSeek(getTimeFromEvent(e.clientX))
    },
    [getTimeFromEvent, onSeek],
  )

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== activePointerIdRef.current) return
      onSeek(getTimeFromEvent(e.clientX))
      endDrag()
    },
    [getTimeFromEvent, onSeek, endDrag],
  )

  const handlePointerCancel = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // iOS fires this instead of pointerup when the system takes the gesture
      // (a second finger starting a pinch, an edge swipe, a long-press callout).
      // Must still end the drag, or every later pointer move on the page seeks.
      if (e.pointerId !== activePointerIdRef.current) return
      endDrag()
    },
    [endDrag],
  )

  // Separate timecoded comments. An annotated comment now always carries an
  // end (its visible span): it gets the range bar below AND its avatar marker,
  // so the drawing can still be opened from the timeline.
  const pointMarkers = comments.filter(
    (c) =>
      c.timecode_start !== null &&
      !c.resolved &&
      (c.timecode_end === null || !!(c as any).annotation),
  )
  // One span per annotation range (a comment can carry several), or one span
  // per plain range comment. Annotated rows also keep their avatar marker so
  // the drawing can still be opened from the timeline.
  const commentRangeSpans: (AnnotationTimeRange & { key: string })[] = comments.flatMap((c) => {
    if (c.timecode_start === null || c.resolved) return []
    const ranges = (c as any).annotation
      ? annotationRangesFor(c as any)
      : c.timecode_end !== null
        ? [{ start: c.timecode_start, end: c.timecode_end }]
        : []
    return ranges.map((range, index) => ({ ...range, key: `${c.id}-${index}` }))
  })

  const playPercent = timeToPercent(currentTime)
  const bufferedPercent = timeToPercent(buffered)

  return (
    <div className={cn('relative flex flex-col w-full group/progress py-1', className)}>
      {/* Track — handlers live here (as upstream), so the invisible hit-area
          extension below can be a plain overflowing child: touches/clicks on it
          bubble up to this element without adding to layout height. */}
      <div
        ref={trackRef}
        data-testid="progress-bar-track"
        className="relative w-full h-1 group-hover/progress:h-1.5 transition-all duration-150 cursor-pointer touch-none bg-border rounded-full"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={endDrag}
      >
        {/* Invisible hit-area extension — no handlers of its own. It overflows
            above/below the thin visual track (out of flow, so it doesn't affect
            layout height) purely to widen the touch/click target. Deliberately
            asymmetric: `-top-1` stays inside this component's own `py-1` root
            padding, so it never reaches into the video area rendered directly
            above (this component has no padding of its own to spare above the
            track — going further up paints over the video, intercepting clicks
            and, in drawing mode, strokes meant for the annotation canvas).
            `-bottom-3.5` clears the root's bottom padding and lands in the
            transport bar's own button gutter below, which does have room. */}
        <div className="absolute -top-1 -bottom-3.5 inset-x-0" />

        {/* Buffered range */}
        <div
          className="absolute inset-y-0 left-0 bg-border-secondary rounded-full"
          style={{ width: `${bufferedPercent}%` }}
        />

        {/* Time-range comment spans (one per range; a comment may have several) */}
        {commentRangeSpans.map((range) => {
          const left = timeToPercent(range.start)
          const right = timeToPercent(range.end)
          return (
            <div
              key={range.key}
              data-testid="comment-range-span"
              className="absolute inset-y-0 bg-yellow-400/40 rounded-full pointer-events-none"
              style={{
                left: `${left}%`,
                width: `${Math.max(0, right - left)}%`,
              }}
            />
          )
        })}

        {/* Playback progress */}
        <div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            width: `${playPercent}%`,
            background: 'linear-gradient(90deg, #6366f1, #818cf8)',
          }}
        />

        {/* Draft annotation ranges: a span and two draggable handles (start /
            end) per range. While they are up they replace the playhead thumb,
            so the drag points on the bar are the two range edges. */}
        {rangeEditing &&
          handleRanges.map((range, index) => {
            const left = timeToPercent(range.start)
            const right = timeToPercent(range.end)
            return (
              <div
                key={`draft-range-${index}`}
                data-testid={`draft-range-span-${index}`}
                className="absolute inset-y-0 rounded-full bg-amber-400/50 pointer-events-none"
                style={{ left: `${left}%`, width: `${Math.max(0, right - left)}%` }}
              />
            )
          })}

        {rangeEditing && (
          <div
            className="absolute top-1/2 h-5 w-px -translate-y-1/2 -translate-x-1/2 bg-white/80 pointer-events-none z-20"
            style={{ left: `${playPercent}%` }}
          />
        )}

        {!rangeEditing && (
          <>
            {/* Playhead thumb */}
            <div
              data-testid="playhead-thumb"
              className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-accent shadow-lg opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/progress:opacity-100 transition-opacity pointer-events-none z-10"
              style={{ left: `${playPercent}%`, transform: 'translateX(-50%) translateY(-50%)' }}
            />
          </>
        )}

        {rangeEditing &&
          // eslint-disable-next-line react-hooks/refs -- handle callbacks close over the drag ref
          handleRanges.map((range, index) =>
            (['start', 'end'] as const).map((edge) => {
              const time = edge === 'start' ? range.start : range.end
              const handleLabel =
                edge === 'start'
                  ? t("Annotation range {{index}} start handle", { index: index + 1 })
                  : t("Annotation range {{index}} end handle", { index: index + 1 })
              const isActive =
                activeRangeHandle?.index === index && activeRangeHandle.edge === edge
              return (
                <button
                  key={`range-handle-${index}-${edge}`}
                  type="button"
                  data-testid={`annotation-range-handle-${index}-${edge}`}
                  aria-label={handleLabel}
                  title={handleLabel}
                  onPointerDown={(e) => beginRangeDrag(e, index, edge)}
                  onPointerMove={moveRangeDrag}
                  onPointerUp={handleRangePointerUp}
                  onPointerCancel={(e) => {
                    if (rangeDragRef.current?.pointerId === e.pointerId) {
                      e.stopPropagation()
                      endRangeDrag(e.pointerId)
                    }
                  }}
                  onLostPointerCapture={() => endRangeDrag()}
                  onKeyDown={(e) => nudgeRangeHandle(e, index, edge)}
                  onDoubleClick={(e) => e.stopPropagation()}
                  className={cn(
                    'absolute top-1/2 z-30 h-4 w-3 -translate-x-1/2 cursor-ew-resize touch-none rounded-[3px] border border-amber-50 bg-amber-400 shadow-md transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    // Start handles sit above the track, end handles below it:
                    // two adjacent ranges share a boundary, and this keeps both
                    // handles at that x independently grabbable (and tells a
                    // start from an end at a glance).
                    edge === 'start' ? '-translate-y-[70%] rounded-t-[5px]' : 'translate-y-[30%] rounded-b-[5px]',
                    isActive && 'scale-110 bg-amber-300',
                  )}
                  style={{ left: `${timeToPercent(time)}%` }}
                />
              )
            }),
          )}
      </div>

      {/* Comment markers row — below the progress bar. pointer-events-none
          on the row itself (with pointer-events-auto on each marker) so this
          row's own empty space doesn't swallow the track's hit-area overlap
          above it — the row was intercepting up to 8 of the overlay's 10
          downward pixels on any asset with a point comment. */}
      {pointMarkers.length > 0 && (
        <div className="relative w-full h-6 mt-0.5 pointer-events-none">
          {pointMarkers.map((c, idx) => {
            if (c.timecode_start === null) return null
            const left = timeToPercent(c.timecode_start)
            const authorName = c.author?.name ?? c.guest_author?.name ?? t('Unknown')
            const color = getAvatarColor(authorName)
            const isHovered = hoveredCommentId === c.id

            return (
              <CommentMarker
                key={c.id}
                comment={c}
                index={idx}
                leftPercent={left}
                authorName={authorName}
                color={color}
                isHovered={isHovered}
                isFocused={focusedCommentId === c.id}
                onHover={() => setHoveredCommentId(c.id)}
                onLeave={() => setHoveredCommentId(null)}
                onSeek={onSeek}
              />
            )
          })}
        </div>
      )}

      {/* Frame preview + time tooltip on bar hover */}
      {hoverTime !== null && !rangeEditing && (
        <div
          data-testid="progress-bar-hover-tooltip"
          className="absolute -top-2 z-30 pointer-events-none"
          style={{ left: hoverX, transform: 'translateX(-50%) translateY(-100%)' }}
        >
          {/* Frame preview */}
          {previewImage && (
            <div className="mb-1 rounded-md overflow-hidden border border-white/15 shadow-2xl">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previewImage} alt="" className="w-40 object-contain bg-black" />
            </div>
          )}
          {/* Time label */}
          <div className="flex justify-center">
            <span className="bg-black/90 text-white text-[11px] font-mono px-2 py-0.5 rounded-md">
              {formatTimecode(hoverTime)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
