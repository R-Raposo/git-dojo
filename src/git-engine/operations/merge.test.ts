import { describe, expect, it } from 'vitest'
import { add } from './add'
import { checkoutSide } from './checkoutSide'
import { commit } from './commit'
import { merge, isAncestor } from './merge'
import { mergeAbort } from './mergeAbort'
import { status } from './status'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function ffRepo(): RepoState {
  // main at c1; feature at c1 -> c2
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'v1\n' } },
      c2: { id: 'c2', parents: ['c1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'v2\n' } },
    },
    branches: { main: 'c1', feature: 'c2' },
    stagingArea: { 'a.txt': 'v1\n' },
    workingDirectory: { 'a.txt': 'v1\n' },
  }
}

function divergedRepo(): RepoState {
  // base c1 { a, b }; main adds c2 changing a; other adds c3 changing b — clean 3-way
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'base', timestamp: 1, tree: { 'a.txt': 'a1\n', 'b.txt': 'b1\n' } },
      c2: { id: 'c2', parents: ['c1'], message: 'ours', timestamp: 2, tree: { 'a.txt': 'a2\n', 'b.txt': 'b1\n' } },
      c3: { id: 'c3', parents: ['c1'], message: 'theirs', timestamp: 3, tree: { 'a.txt': 'a1\n', 'b.txt': 'b2\n' } },
    },
    branches: { main: 'c2', other: 'c3' },
    stagingArea: { 'a.txt': 'a2\n', 'b.txt': 'b1\n' },
    workingDirectory: { 'a.txt': 'a2\n', 'b.txt': 'b1\n' },
  }
}

function conflictRepo(): RepoState {
  // base c1 { a }; main c2 and other c3 both change a differently
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'base', timestamp: 1, tree: { 'a.txt': 'base\n' } },
      c2: { id: 'c2', parents: ['c1'], message: 'ours', timestamp: 2, tree: { 'a.txt': 'ours\n' } },
      c3: { id: 'c3', parents: ['c1'], message: 'theirs', timestamp: 3, tree: { 'a.txt': 'theirs\n' } },
    },
    branches: { main: 'c2', other: 'c3' },
    stagingArea: { 'a.txt': 'ours\n' },
    workingDirectory: { 'a.txt': 'ours\n' },
  }
}

describe('isAncestor', () => {
  it('finds direct and transitive ancestors', () => {
    const { commits } = ffRepo()
    expect(isAncestor(commits, 'c1', 'c2')).toBe(true)
    expect(isAncestor(commits, 'c1', 'c1')).toBe(true)
    expect(isAncestor(commits, 'c2', 'c1')).toBe(false)
  })
})

describe('merge: fast-forward', () => {
  it('moves the current branch ref without creating a commit', () => {
    const repo = ffRepo()
    const result = merge(repo, 'feature')
    expect(result.branches['main']).toBe('c2')
    expect(Object.keys(result.commits)).toHaveLength(2)
    expect(result.workingDirectory).toEqual({ 'a.txt': 'v2\n' })
    expect(result.stagingArea).toEqual({ 'a.txt': 'v2\n' })
  })

  it('is a no-op when already up to date', () => {
    const repo = ffRepo()
    const onFeature: RepoState = {
      ...repo,
      head: { type: 'branch', branchName: 'feature' },
      workingDirectory: { 'a.txt': 'v2\n' },
      stagingArea: { 'a.txt': 'v2\n' },
    }
    expect(merge(onFeature, 'main')).toBe(onFeature)
  })
})

describe('merge: clean 3-way', () => {
  it('creates a two-parent merge commit combining both changes', () => {
    const result = merge(divergedRepo(), 'other')
    const tipId = result.branches['main']
    const tip = result.commits[tipId]
    expect(tip.parents).toEqual(['c2', 'c3'])
    expect(tip.message).toBe("Merge branch 'other'")
    expect(tip.tree).toEqual({ 'a.txt': 'a2\n', 'b.txt': 'b2\n' })
    expect(result.workingDirectory).toEqual(tip.tree)
    expect(result.stagingArea).toEqual(tip.tree)
    expect(result.mergeConflict).toBeUndefined()
  })
})

describe('merge: conflict', () => {
  it('creates no commit, writes markers, and records the conflict', () => {
    const result = merge(conflictRepo(), 'other')
    expect(Object.keys(result.commits)).toHaveLength(3)
    expect(result.branches['main']).toBe('c2')
    expect(result.mergeConflict).toEqual({
      operation: 'merge',
      theirBranchName: 'other',
      theirCommitId: 'c3',
      conflictedPaths: ['a.txt'],
    })
    expect(result.workingDirectory['a.txt']).toBe(
      '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> other\n',
    )
    expect(result.stagingArea['a.txt']).toBeUndefined()
    expect(status(result)['a.txt']).toBe('conflicted')
  })

  it('resolution arc: checkoutSide + add + commit concludes the merge', () => {
    let state = merge(conflictRepo(), 'other')
    state = checkoutSide(state, 'theirs', ['a.txt'])
    state = add(state, ['a.txt'])
    state = commit(state, 'Merge other')
    const tipId = state.branches['main']
    const tip = state.commits[tipId]
    expect(tip.parents).toEqual(['c2', 'c3'])
    expect(tip.tree).toEqual({ 'a.txt': 'theirs\n' })
    expect(state.mergeConflict).toBeUndefined()
    expect(status(state)['a.txt']).toBe('committed')
  })

  it('commit is a no-op while conflicts are unresolved', () => {
    const state = merge(conflictRepo(), 'other')
    expect(commit(state, 'too early')).toBe(state)
  })

  it('commit is a no-op when marker text was staged', () => {
    let state = merge(conflictRepo(), 'other')
    state = add(state, ['a.txt'])
    expect(commit(state, 'markers staged')).toBe(state)
  })

  it('mergeAbort restores the pre-merge tree and clears the conflict', () => {
    const state = merge(conflictRepo(), 'other')
    const aborted = mergeAbort(state)
    expect(aborted.mergeConflict).toBeUndefined()
    expect(aborted.workingDirectory).toEqual({ 'a.txt': 'ours\n' })
    expect(aborted.stagingArea).toEqual({ 'a.txt': 'ours\n' })
    expect(aborted.branches).toEqual(state.branches)
  })

  it('mergeAbort is a no-op without a conflict', () => {
    const repo = conflictRepo()
    expect(mergeAbort(repo)).toBe(repo)
  })

  it('preserves an ignored, untracked file across a merge that produces a conflict', () => {
    const base = conflictRepo()
    const repo: RepoState = {
      ...base,
      commits: {
        ...base.commits,
        c1: { ...base.commits['c1'], tree: { ...base.commits['c1'].tree, '.gitignore': '*.log\n' } },
        c2: { ...base.commits['c2'], tree: { ...base.commits['c2'].tree, '.gitignore': '*.log\n' } },
        c3: { ...base.commits['c3'], tree: { ...base.commits['c3'].tree, '.gitignore': '*.log\n' } },
      },
      stagingArea: { ...base.stagingArea, '.gitignore': '*.log\n' },
      workingDirectory: {
        ...base.workingDirectory,
        '.gitignore': '*.log\n',
        'debug.log': 'leftover debug output',
      },
    }
    const result = merge(repo, 'other')
    expect(result.mergeConflict).toBeDefined()
    expect(result.workingDirectory['debug.log']).toBe('leftover debug output')
  })
})

describe('merge: no-ops', () => {
  it('no-ops on detached HEAD, unknown branch, self-merge, and dirty tree', () => {
    const repo = divergedRepo()
    const detached: RepoState = { ...repo, head: { type: 'detached', commitId: 'c2' } }
    expect(merge(detached, 'other')).toBe(detached)
    expect(merge(repo, 'nope')).toBe(repo)
    expect(merge(repo, 'main')).toBe(repo)
    const dirty: RepoState = { ...repo, workingDirectory: { ...repo.workingDirectory, 'a.txt': 'edited' } }
    expect(merge(dirty, 'other')).toBe(dirty)
  })

  it('does not mutate the input on a conflicted merge', () => {
    const repo = conflictRepo()
    const before = structuredClone(repo)
    merge(repo, 'other')
    expect(repo).toEqual(before)
  })
})

describe('merge: remote-tracking names', () => {
  it('merges origin/<branch> after a fetch-shaped state', () => {
    const repo = ffRepo()
    const tracked: RepoState = {
      ...repo,
      branches: { main: 'c1' },
      remoteTrackingBranches: { 'origin/main': 'c2' },
    }
    const result = merge(tracked, 'origin/main')
    expect(result.branches['main']).toBe('c2')
  })
})
