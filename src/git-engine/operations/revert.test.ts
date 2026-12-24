import { describe, expect, it } from 'vitest'
import { revert } from './revert'
import { checkout } from './checkout'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

// c1 -> c2 (drops 'gone.txt') -> c3 (unrelated edit to other.txt)
function tipRevertRepo(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: {
        id: 'c1',
        parents: [],
        message: 'first',
        timestamp: 1,
        tree: { 'gone.txt': 'v1\n' },
      },
      c2: {
        id: 'c2',
        parents: ['c1'],
        message: 'Remove gone.txt',
        timestamp: 2,
        tree: {},
      },
    },
    branches: { main: 'c2' },
    stagingArea: {},
    workingDirectory: {},
  }
}

// c1 { gone.txt } -> c2 removes gone.txt -> c3 unrelated edit to other.txt
function nonHeadRevertRepo(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: {
        id: 'c1',
        parents: [],
        message: 'first',
        timestamp: 1,
        tree: { 'gone.txt': 'v1\n', 'other.txt': 'a\n' },
      },
      c2: {
        id: 'c2',
        parents: ['c1'],
        message: 'Remove gone.txt',
        timestamp: 2,
        tree: { 'other.txt': 'a\n' },
      },
      c3: {
        id: 'c3',
        parents: ['c2'],
        message: 'Unrelated edit',
        timestamp: 3,
        tree: { 'other.txt': 'b\n' },
      },
    },
    branches: { main: 'c3' },
    stagingArea: { 'other.txt': 'b\n' },
    workingDirectory: { 'other.txt': 'b\n' },
  }
}

// c1 { a.txt: base } -> c2 changes a.txt -> c3 changes a.txt again (conflict target = c2)
function conflictRevertRepo(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'base\n' } },
      c2: { id: 'c2', parents: ['c1'], message: 'set to X', timestamp: 2, tree: { 'a.txt': 'X\n' } },
      c3: { id: 'c3', parents: ['c2'], message: 'set to Y', timestamp: 3, tree: { 'a.txt': 'Y\n' } },
    },
    branches: { main: 'c3' },
    stagingArea: { 'a.txt': 'Y\n' },
    workingDirectory: { 'a.txt': 'Y\n' },
  }
}

describe('revert: clean, HEAD tip', () => {
  it('creates a single-parent commit that restores the pre-target tree', () => {
    const repo = tipRevertRepo()
    const result = revert(repo, 'HEAD')

    const tipId = result.branches['main']
    expect(tipId).not.toBe('c2')
    const tip = result.commits[tipId]
    expect(tip.parents).toEqual(['c2'])
    expect(tip.message).toBe('Revert "Remove gone.txt"')
    expect(tip.tree).toEqual({ 'gone.txt': 'v1\n' })
    expect(result.workingDirectory).toEqual({ 'gone.txt': 'v1\n' })
    expect(result.stagingArea).toEqual({ 'gone.txt': 'v1\n' })
    expect(result.mergeConflict).toBeUndefined()
  })
})

describe('revert: clean, non-HEAD ancestor', () => {
  it('reverts an older commit while keeping a later unrelated commit intact', () => {
    const repo = nonHeadRevertRepo()
    const result = revert(repo, 'c2')

    const tipId = result.branches['main']
    const tip = result.commits[tipId]
    expect(tip.parents).toEqual(['c3'])
    expect(tip.tree).toEqual({ 'gone.txt': 'v1\n', 'other.txt': 'b\n' })
    expect(result.mergeConflict).toBeUndefined()
  })
})

describe('revert: conflict', () => {
  it('sets mergeConflict and writes conflict markers instead of committing', () => {
    const repo = conflictRevertRepo()
    const before = Object.keys(repo.commits).length
    const result = revert(repo, 'c2')

    expect(Object.keys(result.commits)).toHaveLength(before)
    expect(result.branches['main']).toBe('c3')
    expect(result.mergeConflict).toEqual({
      operation: 'revert',
      theirBranchName: 'Revert "set to X"',
      theirCommitId: 'c1',
      conflictedPaths: ['a.txt'],
    })
    expect(result.workingDirectory['a.txt']).toBe(
      '<<<<<<< HEAD\nY\n=======\nbase\n>>>>>>> Revert "set to X"\n',
    )
    expect(result.stagingArea['a.txt']).toBeUndefined()
  })
})

describe('revert: no-ops', () => {
  it('no-ops on an unresolvable target', () => {
    const repo = tipRevertRepo()
    expect(revert(repo, 'nope')).toBe(repo)
  })

  it('no-ops on a dirty working tree', () => {
    const repo = tipRevertRepo()
    const dirty: RepoState = { ...repo, workingDirectory: { 'gone.txt': 'edited' } }
    expect(revert(dirty, 'HEAD')).toBe(dirty)
  })

  it('no-ops on the root commit (nothing to diff against)', () => {
    const repo = tipRevertRepo()
    expect(revert(repo, 'c1')).toBe(repo)
  })

  it('no-ops on a merge-commit target', () => {
    const repo = tipRevertRepo()
    const mergeCommit = {
      id: 'm1',
      parents: ['c1', 'c2'],
      message: 'a merge',
      timestamp: 3,
      tree: {},
    }
    const withMerge: RepoState = {
      ...repo,
      commits: { ...repo.commits, m1: mergeCommit },
      branches: { main: 'm1' },
    }
    expect(revert(withMerge, 'm1')).toBe(withMerge)
  })

  it('no-ops while a conflict is already in progress', () => {
    const repo = tipRevertRepo()
    const withConflict: RepoState = {
      ...repo,
      mergeConflict: { operation: 'merge', theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: ['a.txt'] },
    }
    expect(revert(withConflict, 'HEAD')).toBe(withConflict)
  })
})

describe('revert: detached HEAD', () => {
  it('moves the detached commitId without touching any branch', () => {
    const repo = checkout(tipRevertRepo(), 'c2')
    expect(repo.head.type).toBe('detached')
    const result = revert(repo, 'HEAD')
    expect(result.head.type).toBe('detached')
    expect(result.branches['main']).toBe('c2')
  })
})

describe('revert: immutability', () => {
  it('does not mutate the input repoState', () => {
    const repo = tipRevertRepo()
    const before = structuredClone(repo)
    revert(repo, 'HEAD')
    expect(repo).toEqual(before)
  })
})
