import { describe, expect, it } from 'vitest'
import { resolveHeadCommitId, resolveHeadTree } from './resolveHead'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('resolveHeadCommitId', () => {
  it('returns undefined for an unborn branch', () => {
    const repo = createEmptyRepo()
    expect(resolveHeadCommitId(repo)).toBeUndefined()
  })

  it('returns the commit id the current branch points at', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
    }
    expect(resolveHeadCommitId(repo)).toBe('c1')
  })

  it('returns the detached commit id when HEAD is detached', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
      head: { type: 'detached', commitId: 'c1' },
    }
    expect(resolveHeadCommitId(repo)).toBe('c1')
  })
})

describe('resolveHeadTree', () => {
  it('returns an empty tree for an unborn branch', () => {
    const repo = createEmptyRepo()
    expect(resolveHeadTree(repo)).toEqual({})
  })

  it("returns the current commit's tree", () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: {
          id: 'c1',
          parents: [],
          message: 'first',
          timestamp: 1,
          tree: { 'a.txt': 'hello' },
        },
      },
      branches: { main: 'c1' },
    }
    expect(resolveHeadTree(repo)).toEqual({ 'a.txt': 'hello' })
  })
})
