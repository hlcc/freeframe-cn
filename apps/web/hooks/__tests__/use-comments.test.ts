import { describe, expect, it } from 'vitest'
import {
  commentTreeContains,
  insertCommentIntoTree,
  withCommentAnnotationRanges,
  type CommentWithReplies,
} from '../use-comments'

// Minimal comment factory — only the fields insertCommentIntoTree touches.
function c(id: string, replies: CommentWithReplies[] = []): CommentWithReplies {
  return { id, replies } as CommentWithReplies
}

describe('insertCommentIntoTree', () => {
  it('appends a top-level comment to the root', () => {
    const tree = [c('a'), c('b')]
    const out = insertCommentIntoTree(tree, c('new'))
    expect(out.map((x) => x.id)).toEqual(['a', 'b', 'new'])
  })

  it('nests a reply under its parent', () => {
    const tree = [c('a'), c('p', [c('r1')])]
    const out = insertCommentIntoTree(tree, c('r2'), 'p')
    expect(out[1].replies.map((x) => x.id)).toEqual(['r1', 'r2'])
    expect(out[0].replies).toEqual([]) // untouched sibling
  })

  it('nests a reply under a deeply-nested parent', () => {
    const tree = [c('a', [c('b', [c('c')])])]
    const out = insertCommentIntoTree(tree, c('d'), 'c')
    expect(out[0].replies[0].replies[0].replies.map((x) => x.id)).toEqual(['d'])
  })

  it('does not mutate the input tree', () => {
    const tree = [c('p', [])]
    const snapshot = JSON.stringify(tree)
    insertCommentIntoTree(tree, c('r'), 'p')
    expect(JSON.stringify(tree)).toBe(snapshot)
  })

  it('returns the tree unchanged when the parent is not found', () => {
    const tree = [c('a'), c('b')]
    const out = insertCommentIntoTree(tree, c('r'), 'missing')
    expect(out.map((x) => x.id)).toEqual(['a', 'b'])
  })
})


describe('commentTreeContains', () => {
  it('finds a top-level comment or a deeply nested reply', () => {
    const tree = [c('a', [c('b', [c('c')])])]
    expect(commentTreeContains(tree, 'a')).toBe(true)
    expect(commentTreeContains(tree, 'c')).toBe(true)
    expect(commentTreeContains(tree, 'missing')).toBe(false)
    expect(commentTreeContains([], 'a')).toBe(false)
  })
})

describe('withCommentAnnotationRanges', () => {
  function annotated(id: string, replies: CommentWithReplies[] = []): CommentWithReplies {
    return {
      id,
      replies,
      timecode_start: 2,
      timecode_end: 4,
      annotation: { id: `ann-${id}`, comment_id: id, drawing_data: {}, ranges: [{ start: 2, end: 4 }] },
    } as CommentWithReplies
  }

  it('replaces the target comment’s ranges and overall timecode span, including nested replies', () => {
    const tree = [annotated('a', [annotated('r')]), annotated('b')]
    const ranges = [
      { start: 1.5, end: 3 },
      { start: 8, end: 10.5 },
    ]
    const out = withCommentAnnotationRanges(tree, 'r', ranges)
    const reply = out[0].replies[0]
    expect(reply.annotation?.ranges).toEqual(ranges)
    expect(reply.timecode_start).toBe(1.5)
    expect(reply.timecode_end).toBe(10.5)
    // Siblings and the top-level comment are untouched (new tree, no mutation).
    expect(out[0].annotation?.ranges).toEqual([{ start: 2, end: 4 }])
    expect(out[1]).toBe(tree[1])
    expect(tree[0].replies[0].annotation?.ranges).toEqual([{ start: 2, end: 4 }])
  })

  it('returns a new tree unchanged when the comment is not found', () => {
    const tree = [annotated('a')]
    const out = withCommentAnnotationRanges(tree, 'missing', [{ start: 1, end: 2 }])
    expect(out).not.toBe(tree)
    expect(out.map((x) => x.id)).toEqual(['a'])
    expect(out[0].annotation?.ranges).toEqual([{ start: 2, end: 4 }])
  })
})
