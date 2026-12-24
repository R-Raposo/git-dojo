import { describe, expect, it } from 'vitest'
import { reset } from './reset'
import { createEmptyRepo } from '../createEmptyRepo'
import type { Commit, RepoState } from '../types'

const c1: Commit = { id: 'c1', parents: [], message: 'Open the cafe', timestamp: 1, tree: { 'menu.txt': 'v1' } }
const c2: Commit = { id: 'c2', parents: ['c1'], message: 'Add recipes', timestamp: 2, tree: { 'menu.txt': 'v1', 'recipes.txt': 'r1' } }
const c3: Commit = { id: 'c3', parents: ['c2'], message: 'Add specials', timestamp: 3, tree: { 'menu.txt': 'v1', 'recipes.txt': 'r1', 'specials.txt': 's1' } }

function baseState(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: { c1, c2, c3 },
    branches: { main: 'c3' },
    stagingArea: { ...c3.tree },
    workingDirectory: { ...c3.tree },
  }
}

describe('reset', () => {
  it('soft: moves the branch ref only, leaves staging and working directory untouched', () => {
    const state = { ...baseState(), stagingArea: { ...c3.tree, 'draft.txt': 'd1' }, workingDirectory: { ...c3.tree, 'draft.txt': 'd1' } }
    const next = reset(state, 'HEAD~1', 'soft')
    expect(next.branches.main).toBe('c2')
    expect(next.stagingArea).toEqual(state.stagingArea)
    expect(next.workingDirectory).toEqual(state.workingDirectory)
    expect(next.head).toEqual({ type: 'branch', branchName: 'main' })
  })

  it('mixed: moves the ref and resets staging to the target tree, leaves working directory untouched', () => {
    const state = { ...baseState(), workingDirectory: { ...c3.tree, 'draft.txt': 'd1' } }
    const next = reset(state, 'HEAD~1', 'mixed')
    expect(next.branches.main).toBe('c2')
    expect(next.stagingArea).toEqual(c2.tree)
    expect(next.workingDirectory).toEqual(state.workingDirectory)
  })

  it('hard: moves the ref and resets both staging and working directory to the target tree', () => {
    const state = baseState()
    const next = reset(state, 'HEAD~1', 'hard')
    expect(next.branches.main).toBe('c2')
    expect(next.stagingArea).toEqual(c2.tree)
    expect(next.workingDirectory).toEqual(c2.tree)
  })

  it('hard: preserves ignored/untracked files in the working directory', () => {
    const state = {
      ...baseState(),
      workingDirectory: { ...c3.tree, '.gitignore': '*.log\n', 'debug.log': 'log contents' },
    }
    const next = reset(state, 'HEAD~1', 'hard')
    expect(next.workingDirectory['debug.log']).toBe('log contents')
  })

  it('is a no-op when target does not resolve to a known commit', () => {
    const state = baseState()
    expect(reset(state, 'nonexistent', 'hard')).toBe(state)
  })

  it('is a no-op mid-conflict', () => {
    const state: RepoState = {
      ...baseState(),
      mergeConflict: { operation: 'merge', theirBranchName: 'feature', theirCommitId: 'c2', conflictedPaths: ['menu.txt'] },
    }
    expect(reset(state, 'HEAD~1', 'hard')).toBe(state)
  })

  it('resets a detached HEAD by moving head.commitId, not a branch', () => {
    const state: RepoState = { ...baseState(), head: { type: 'detached', commitId: 'c3' } }
    const next = reset(state, 'HEAD~1', 'soft')
    expect(next.head).toEqual({ type: 'detached', commitId: 'c2' })
    expect(next.branches.main).toBe('c3')
  })

  it('does not mutate the original repoState (immutability)', () => {
    const state = baseState()
    const snapshotBranches = { ...state.branches }
    reset(state, 'HEAD~1', 'hard')
    expect(state.branches).toEqual(snapshotBranches)
  })

  it('shares untouched top-level fields structurally on a soft reset', () => {
    const state = baseState()
    const next = reset(state, 'HEAD~1', 'soft')
    expect(next.stagingArea).toBe(state.stagingArea)
    expect(next.workingDirectory).toBe(state.workingDirectory)
    expect(next.commits).toBe(state.commits)
  })
})
