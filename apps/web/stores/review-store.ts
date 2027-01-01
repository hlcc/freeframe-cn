import { create } from 'zustand'
import type { Asset, AssetVersion } from '@/types'
import {
  MIN_ANNOTATION_RANGE_SECONDS,
  roundAnnotationTime,
  type AnnotationTimeRange,
} from '@/lib/annotation-time'

type DrawingTool = 'pen' | 'rectangle' | 'arrow' | 'line'
export type TimeFormat = 'standard' | 'timecode' | 'frames'

interface ReviewState {
  currentAsset: Asset | null
  currentVersion: AssetVersion | null
  playheadTime: number
  seekTarget: { time: number; id: number; pause?: boolean } | null
  focusedCommentId: string | null
  pendingAnnotation: Record<string, unknown> | null
  activeAnnotation: Record<string, unknown> | null
  /** Time spans the active annotation is shown for; null/empty = untimed (images). */
  activeAnnotationRanges: AnnotationTimeRange[] | null
  /** Spans of the drawing being authored, so its canvas + timeline handles follow them. */
  draftAnnotationRanges: AnnotationTimeRange[] | null
  /** Which composer owns the draft ranges (compare mounts two inputs at once). */
  draftAnnotationOwner: string | null
  timeFormat: TimeFormat
  isDrawingMode: boolean
  drawingTool: DrawingTool
  drawingColor: string
  brushSize: number
  setCurrentAsset: (asset: Asset) => void
  setCurrentVersion: (version: AssetVersion) => void
  setPlayheadTime: (time: number) => void
  seekTo: (time: number, pause?: boolean) => void
  setFocusedCommentId: (id: string | null) => void
  setPendingAnnotation: (data: Record<string, unknown> | null) => void
  setActiveAnnotation: (
    data: Record<string, unknown> | null,
    ranges?: AnnotationTimeRange[] | null,
  ) => void
  /** Update the shown annotation's spans without replacing its drawing. */
  setActiveAnnotationRanges: (ranges: AnnotationTimeRange[] | null) => void
  setDraftAnnotationRanges: (owner: string, ranges: AnnotationTimeRange[]) => void
  clearDraftAnnotationRanges: (owner: string) => void
  updateDraftAnnotationRange: (index: number, edge: 'start' | 'end', time: number) => void
  setTimeFormat: (format: TimeFormat) => void
  toggleDrawingMode: () => void
  setIsDrawingMode: (mode: boolean) => void
  setDrawingTool: (tool: DrawingTool) => void
  setDrawingColor: (color: string) => void
  setBrushSize: (size: number) => void
  reset: () => void
}

const initialState = {
  currentAsset: null,
  currentVersion: null,
  playheadTime: 0,
  seekTarget: null,
  focusedCommentId: null,
  pendingAnnotation: null,
  activeAnnotation: null,
  activeAnnotationRanges: null,
  draftAnnotationRanges: null,
  draftAnnotationOwner: null,
  timeFormat: 'timecode' as TimeFormat,
  isDrawingMode: false,
  drawingTool: 'pen' as DrawingTool,
  drawingColor: '#FF3B30',
  brushSize: 4,
}

export const useReviewStore = create<ReviewState>()((set) => ({
  ...initialState,

  setCurrentAsset: (asset: Asset) => {
    set({ currentAsset: asset, playheadTime: 0, seekTarget: null })
  },

  setCurrentVersion: (version: AssetVersion) => {
    set((state) =>
      state.currentVersion != null && state.currentVersion.id !== version.id
        ? {
            currentVersion: version,
            activeAnnotation: null,
            activeAnnotationRanges: null,
            focusedCommentId: null,
          }
        : { currentVersion: version },
    )
  },

  setPlayheadTime: (time: number) => {
    set({ playheadTime: time })
  },

  seekTo: (time: number, pause?: boolean) => {
    set({ seekTarget: { time, id: Date.now(), pause }, playheadTime: time })
  },

  setFocusedCommentId: (id: string | null) => {
    set({ focusedCommentId: id })
  },

  setPendingAnnotation: (data: Record<string, unknown> | null) => {
    set({ pendingAnnotation: data })
  },

  setActiveAnnotation: (data, ranges = null) => {
    set({ activeAnnotation: data, activeAnnotationRanges: data ? ranges : null })
  },

  setActiveAnnotationRanges: (ranges) => {
    set((state) => (state.activeAnnotation ? { activeAnnotationRanges: ranges } : state))
  },

  setDraftAnnotationRanges: (owner, ranges) => {
    set({ draftAnnotationOwner: owner, draftAnnotationRanges: ranges })
  },

  clearDraftAnnotationRanges: (owner) => {
    set((state) =>
      state.draftAnnotationOwner === owner
        ? { draftAnnotationOwner: null, draftAnnotationRanges: null }
        : state,
    )
  },

  updateDraftAnnotationRange: (index, edge, time) => {
    set((state) => {
      const ranges = state.draftAnnotationRanges
      const current = ranges?.[index]
      if (!ranges || !current || !Number.isFinite(time)) return state
      const next =
        edge === 'start'
          ? {
              start: Math.max(
                0,
                Math.min(roundAnnotationTime(time), current.end - MIN_ANNOTATION_RANGE_SECONDS),
              ),
              end: current.end,
            }
          : {
              start: current.start,
              end: Math.max(roundAnnotationTime(time), current.start + MIN_ANNOTATION_RANGE_SECONDS),
            }
      return { draftAnnotationRanges: ranges.map((range, i) => (i === index ? next : range)) }
    })
  },

  setTimeFormat: (format: TimeFormat) => {
    set({ timeFormat: format })
  },

  toggleDrawingMode: () => {
    set((state) => ({ isDrawingMode: !state.isDrawingMode }))
  },

  setIsDrawingMode: (mode: boolean) => {
    set({ isDrawingMode: mode })
  },

  setDrawingTool: (tool: DrawingTool) => {
    set({ drawingTool: tool })
  },

  setDrawingColor: (color: string) => {
    set({ drawingColor: color })
  },

  setBrushSize: (size: number) => {
    set({ brushSize: size })
  },

  reset: () => {
    set(initialState)
  },
}))
