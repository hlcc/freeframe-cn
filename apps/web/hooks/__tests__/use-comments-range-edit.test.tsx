import { describe, expect, it, vi, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useReviewStore } from '@/stores/review-store'
import type { CommentWithReplies } from '../use-comments'

const apiDelete = vi.hoisted(() => vi.fn())
const apiPatch = vi.hoisted(() => vi.fn())
const swrMutate = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api', () => ({
  api: { delete: apiDelete, patch: apiPatch, get: vi.fn(), post: vi.fn() },
}))
vi.mock('swr', () => ({
  default: () => ({ data: [], error: null, isLoading: false, mutate: swrMutate }),
}))

import { useComments } from '../use-comments'

function comment(id: string, replies: CommentWithReplies[] = []) {
  return { id, replies } as CommentWithReplies
}

beforeEach(() => {
  useReviewStore.getState().reset()
  apiDelete.mockReset().mockResolvedValue(undefined)
  apiPatch.mockReset().mockResolvedValue({})
  swrMutate.mockReset()
})

describe('useComments.deleteComment', () => {
  it('clears the focused comment and its active annotation once that comment is gone', async () => {
    swrMutate.mockResolvedValue([])
    useReviewStore.setState({
      focusedCommentId: 'c1',
      activeAnnotation: { objects: [{ type: 'path' }] },
      activeAnnotationRanges: [{ start: 2, end: 4 }],
    })
    const { result } = renderHook(() => useComments('a1', 'v1'))
    await act(async () => {
      await result.current.deleteComment('c1')
    })
    const state = useReviewStore.getState()
    expect(state.focusedCommentId).toBeNull()
    expect(state.activeAnnotation).toBeNull()
    expect(state.activeAnnotationRanges).toBeNull()
  })

  it('also clears when the deleted comment was a parent of the focused reply', async () => {
    swrMutate.mockResolvedValue([])
    useReviewStore.setState({
      focusedCommentId: 'reply-1',
      activeAnnotation: { objects: [{}] },
      activeAnnotationRanges: [{ start: 5, end: 7 }],
    })
    const { result } = renderHook(() => useComments('a1', 'v1'))
    await act(async () => {
      await result.current.deleteComment('parent')
    })
    expect(useReviewStore.getState().focusedCommentId).toBeNull()
    expect(useReviewStore.getState().activeAnnotation).toBeNull()
  })

  it('leaves the annotation alone when the focused comment is still in the refreshed tree', async () => {
    swrMutate.mockResolvedValue([comment('c2')])
    useReviewStore.setState({
      focusedCommentId: 'c2',
      activeAnnotation: { objects: [{}] },
      activeAnnotationRanges: [{ start: 2, end: 4 }],
    })
    const { result } = renderHook(() => useComments('a1', 'v1'))
    await act(async () => {
      await result.current.deleteComment('c1')
    })
    expect(useReviewStore.getState().focusedCommentId).toBe('c2')
    expect(useReviewStore.getState().activeAnnotation).toEqual({ objects: [{}] })
  })
})

describe('useComments.updateAnnotationRanges', () => {
  it('PATCHes the dedicated annotation-ranges route and revalidates', async () => {
    const ranges = [{ start: 1, end: 2.5 }, { start: 6, end: 8 }]
    swrMutate.mockResolvedValue([])
    const { result } = renderHook(() => useComments('a1', 'v1'))
    await act(async () => {
      await result.current.updateAnnotationRanges('c1', ranges)
    })
    expect(apiPatch).toHaveBeenCalledWith('/comments/c1/annotation-ranges', { ranges })
    expect(swrMutate).toHaveBeenCalled()
  })
})
