import { describe, expect, it } from 'vitest'
import { resolveRelativeRef } from './resolveRelativeRef'
import { createEmptyRepo } from '../createEmptyRepo'
import type { Commit, RepoState } from '../types'

const c1: Commit = { id: 'c1', parents: [], message: 'Open the cafe', timestamp: 1, tree: {} }
const c2: Commit = { id: 'c2', parents: ['c1'], message: 'Add recipes', timestamp: 2, tree: {} }
const c3: Commit = { id: 'c3', parents: ['c2'], message: 'Add specials', timestamp: 3, tree: {} }
const merge: Commit = {
  id: 'm1',
  parents: ['c3', 'c2'],
  message: 'Merge branch',
  timestamp: 4,
  tree: {},
}

function repoAt(head: RepoState['head']): RepoState {
  return {
    ...createEmptyRepo(),
    commits: { c1, c2, c3, m1: merge },
    branches: { main: 'c3', feature: 'c2' },
    head,
  }
}

describe('resolveRelativeRef', () => {
  it('resolves HEAD to the current branch tip', () => {
    expect(resolveRelativeRef(repoAt({ type: 'branch', branchName: 'main' }), 'HEAD')).toBe('c3')
  })

  it('resolves HEAD~0 to the same commit as HEAD', () => {
    expect(resolveRelativeRef(repoAt({ type: 'branch', branchName: 'main' }), 'HEAD~0')).toBe('c3')
  })

  it('resolves HEAD~n for various n', () => {
    const state = repoAt({ type: 'branch', branchName: 'main' })
    expect(resolveRelativeRef(state, 'HEAD~1')).toBe('c2')
    expect(resolveRelativeRef(state, 'HEAD~2')).toBe('c1')
  })

  it('resolves HEAD with a detached HEAD', () => {
    expect(resolveRelativeRef(repoAt({ type: 'detached', commitId: 'c2' }), 'HEAD~1')).toBe('c1')
  })

  it('resolves <branch>~n', () => {
    const state = repoAt({ type: 'branch', branchName: 'feature' })
    expect(resolveRelativeRef(state, 'main~1')).toBe('c2')
    expect(resolveRelativeRef(state, 'main~2')).toBe('c1')
  })

  it('resolves a plain commit id', () => {
    const state = repoAt({ type: 'branch', branchName: 'main' })
    expect(resolveRelativeRef(state, 'c1')).toBe('c1')
  })

  it('resolves a plain branch name', () => {
    const state = repoAt({ type: 'branch', branchName: 'main' })
    expect(resolveRelativeRef(state, 'feature')).toBe('c2')
  })

  it('returns undefined when the walk runs out of parents', () => {
    const state = repoAt({ type: 'branch', branchName: 'main' })
    expect(resolveRelativeRef(state, 'HEAD~5')).toBeUndefined()
  })

  it('returns undefined for an unresolvable ref', () => {
    const state = repoAt({ type: 'branch', branchName: 'main' })
    expect(resolveRelativeRef(state, 'nonexistent')).toBeUndefined()
  })

  it("follows a merge commit's first parent only for ~1", () => {
    const state = repoAt({ type: 'detached', commitId: 'm1' })
    expect(resolveRelativeRef(state, 'HEAD~1')).toBe('c3')
  })
})
