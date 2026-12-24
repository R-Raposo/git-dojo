import { describe, expect, it } from 'vitest'
import { cherryPick } from './cherryPick'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

// main: c1 -> c2. weekend-menu diverges from c1: c1 -> w1 (adds 'brunch.txt').
function divergedRepo(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'base\n' } },
      c2: {
        id: 'c2',
        parents: ['c1'],
        message: 'second on main',
        timestamp: 2,
        tree: { 'a.txt': 'base\n', 'b.txt': 'new on main\n' },
      },
      w1: {
        id: 'w1',
        parents: ['c1'],
        message: 'Add brunch special',
        timestamp: 2,
        tree: { 'a.txt': 'base\n', 'brunch.txt': 'brunch\n' },
      },
    },
    branches: { main: 'c2', 'weekend-menu': 'w1' },
    stagingArea: { 'a.txt': 'base\n', 'b.txt': 'new on main\n' },
    workingDirectory: { 'a.txt': 'base\n', 'b.txt': 'new on main\n' },
  }
}

// main: c1 -> c2 (edits a.txt to 'X'). side: c1 -> s1 (edits a.txt to 'Y', same line).
function conflictingRepo(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'base\n' } },
      c2: { id: 'c2', parents: ['c1'], message: 'set to X', timestamp: 2, tree: { 'a.txt': 'X\n' } },
      s1: { id: 's1', parents: ['c1'], message: 'set to Y', timestamp: 2, tree: { 'a.txt': 'Y\n' } },
    },
    branches: { main: 'c2', side: 's1' },
    stagingArea: { 'a.txt': 'X\n' },
    workingDirectory: { 'a.txt': 'X\n' },
  }
}

describe('cherryPick: clean case', () => {
  it('creates a single-parent commit on HEAD carrying the target commit change and message', () => {
    const repo = divergedRepo()
    const result = cherryPick(repo, 'w1')

    const tipId = result.branches['main']
    expect(tipId).not.toBe('c2')
    expect(tipId).not.toBe('w1')
    const tip = result.commits[tipId]
    expect(tip.parents).toEqual(['c2'])
    expect(tip.message).toBe('Add brunch special')
    expect(tip.tree).toEqual({ 'a.txt': 'base\n', 'b.txt': 'new on main\n', 'brunch.txt': 'brunch\n' })
    expect(result.workingDirectory).toEqual(tip.tree)
    expect(result.stagingArea).toEqual(tip.tree)
    expect(result.mergeConflict).toBeUndefined()
    // weekend-menu itself is untouched.
    expect(result.branches['weekend-menu']).toBe('w1')
    expect(result.commits['w1']).toEqual(repo.commits['w1'])
  })

  it('resolves a branch-tip name as the target', () => {
    const repo = divergedRepo()
    const result = cherryPick(repo, 'weekend-menu')
    expect(result.commits[result.branches['main']].message).toBe('Add brunch special')
  })
})

describe('cherryPick: conflict', () => {
  it('sets mergeConflict and writes conflict markers instead of committing', () => {
    const repo = conflictingRepo()
    const before = Object.keys(repo.commits).length
    const result = cherryPick(repo, 's1')

    expect(Object.keys(result.commits)).toHaveLength(before)
    expect(result.branches['main']).toBe('c2')
    expect(result.mergeConflict).toEqual({
      operation: 'cherry-pick',
      theirBranchName: 'set to Y',
      theirCommitId: 's1',
      conflictedPaths: ['a.txt'],
    })
    expect(result.workingDirectory['a.txt']).toBe(
      '<<<<<<< HEAD\nX\n=======\nY\n>>>>>>> set to Y\n',
    )
    expect(result.stagingArea['a.txt']).toBeUndefined()
  })
})

describe('cherryPick: no-ops', () => {
  it('no-ops on an unresolvable target', () => {
    const repo = divergedRepo()
    expect(cherryPick(repo, 'nope')).toBe(repo)
  })

  it('no-ops on a dirty working tree', () => {
    const repo = divergedRepo()
    const dirty: RepoState = { ...repo, workingDirectory: { ...repo.workingDirectory, 'a.txt': 'edited' } }
    expect(cherryPick(dirty, 'w1')).toBe(dirty)
  })

  it('no-ops while a conflict is already in progress', () => {
    const repo = divergedRepo()
    const withConflict: RepoState = {
      ...repo,
      mergeConflict: { operation: 'merge', theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: ['a.txt'] },
    }
    expect(cherryPick(withConflict, 'w1')).toBe(withConflict)
  })

  it('no-ops on a merge-commit target', () => {
    const repo = divergedRepo()
    const mergeCommit = {
      id: 'm1',
      parents: ['c2', 'w1'],
      message: 'a merge',
      timestamp: 3,
      tree: {},
    }
    const withMerge: RepoState = { ...repo, commits: { ...repo.commits, m1: mergeCommit } }
    expect(cherryPick(withMerge, 'm1')).toBe(withMerge)
  })

  it('no-ops when target is already an ancestor of HEAD', () => {
    const repo = divergedRepo()
    expect(cherryPick(repo, 'c1')).toBe(repo)
    expect(cherryPick(repo, 'c2')).toBe(repo)
  })
})

describe('cherryPick: detached HEAD', () => {
  it('moves the detached commitId without touching any branch', () => {
    const repo: RepoState = { ...divergedRepo(), head: { type: 'detached', commitId: 'c2' } }
    const result = cherryPick(repo, 'w1')
    expect(result.head.type).toBe('detached')
    expect(result.branches['main']).toBe('c2')
    if (result.head.type === 'detached') {
      expect(result.commits[result.head.commitId].message).toBe('Add brunch special')
    }
  })
})

describe('cherryPick: immutability', () => {
  it('does not mutate the input repoState', () => {
    const repo = divergedRepo()
    const before = structuredClone(repo)
    cherryPick(repo, 'w1')
    expect(repo).toEqual(before)
  })
})
