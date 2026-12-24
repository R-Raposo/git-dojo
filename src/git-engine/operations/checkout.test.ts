import { describe, expect, it } from 'vitest'
import { checkout } from './checkout'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithTwoBranches(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'v1' } },
      c2: { id: 'c2', parents: ['c1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'v2' } },
    },
    branches: { main: 'c1', feature: 'c2' },
    stagingArea: { 'a.txt': 'v1' },
    workingDirectory: { 'a.txt': 'v1' },
  }
}

describe('checkout', () => {
  it('switches to another branch and replaces working dir and staging with its tree', () => {
    const result = checkout(repoWithTwoBranches(), 'feature')
    expect(result.head).toEqual({ type: 'branch', branchName: 'feature' })
    expect(result.workingDirectory).toEqual({ 'a.txt': 'v2' })
    expect(result.stagingArea).toEqual({ 'a.txt': 'v2' })
  })

  it('detaches HEAD when the target is a commit id', () => {
    const result = checkout(repoWithTwoBranches(), 'c2')
    expect(result.head).toEqual({ type: 'detached', commitId: 'c2' })
    expect(result.workingDirectory).toEqual({ 'a.txt': 'v2' })
  })

  it('prefers a branch over a commit when a name is both', () => {
    const repo = repoWithTwoBranches()
    const withOddBranch: RepoState = {
      ...repo,
      branches: { ...repo.branches, c2: 'c1' },
    }
    const result = checkout(withOddBranch, 'c2')
    expect(result.head).toEqual({ type: 'branch', branchName: 'c2' })
  })

  it('moves only HEAD when the target points at the current commit, even with a dirty tree', () => {
    const repo = repoWithTwoBranches()
    const dirty: RepoState = {
      ...repo,
      branches: { ...repo.branches, twin: 'c1' },
      workingDirectory: { 'a.txt': 'edited' },
    }
    const result = checkout(dirty, 'twin')
    expect(result.head).toEqual({ type: 'branch', branchName: 'twin' })
    expect(result.workingDirectory).toBe(dirty.workingDirectory)
    expect(result.stagingArea).toBe(dirty.stagingArea)
  })

  it('is a no-op when the tree is dirty and the target is a different commit', () => {
    const dirty: RepoState = {
      ...repoWithTwoBranches(),
      workingDirectory: { 'a.txt': 'edited' },
    }
    expect(checkout(dirty, 'feature')).toBe(dirty)
  })

  it('is a no-op for an unknown target', () => {
    const repo = repoWithTwoBranches()
    expect(checkout(repo, 'nope')).toBe(repo)
  })

  it('is a no-op when already on the target branch', () => {
    const repo = repoWithTwoBranches()
    expect(checkout(repo, 'main')).toBe(repo)
  })

  it('is a no-op during a merge conflict', () => {
    const repo: RepoState = {
      ...repoWithTwoBranches(),
      mergeConflict: { operation: 'merge', theirBranchName: 'x', theirCommitId: 'c2', conflictedPaths: [] },
    }
    expect(checkout(repo, 'feature')).toBe(repo)
  })

  it('does not mutate the input', () => {
    const repo = repoWithTwoBranches()
    const before = structuredClone(repo)
    checkout(repo, 'feature')
    expect(repo).toEqual(before)
  })

  it('preserves an ignored, untracked file across a wholesale tree replacement', () => {
    const base = repoWithTwoBranches()
    const repo: RepoState = {
      ...base,
      commits: {
        c1: { ...base.commits['c1'], tree: { 'a.txt': 'v1', '.gitignore': '*.log\n' } },
        c2: { ...base.commits['c2'], tree: { 'a.txt': 'v2', '.gitignore': '*.log\n' } },
      },
      stagingArea: { 'a.txt': 'v1', '.gitignore': '*.log\n' },
      workingDirectory: {
        'a.txt': 'v1',
        '.gitignore': '*.log\n',
        'debug.log': 'leftover debug output',
      },
    }
    const result = checkout(repo, 'feature')
    expect(result.workingDirectory).toEqual({
      'a.txt': 'v2',
      '.gitignore': '*.log\n',
      'debug.log': 'leftover debug output',
    })
  })

  it('deletes a tracked-then-ignored file when switching to a branch whose tree lacks it', () => {
    const base = repoWithTwoBranches()
    const repo: RepoState = {
      ...base,
      commits: {
        c1: {
          ...base.commits['c1'],
          tree: { 'a.txt': 'v1', '.gitignore': '*.log\n', 'debug.log': 'force-added' },
        },
        c2: { ...base.commits['c2'], tree: { 'a.txt': 'v2', '.gitignore': '*.log\n' } },
      },
      stagingArea: { 'a.txt': 'v1', '.gitignore': '*.log\n', 'debug.log': 'force-added' },
      workingDirectory: {
        'a.txt': 'v1',
        '.gitignore': '*.log\n',
        'debug.log': 'force-added',
      },
    }
    const result = checkout(repo, 'feature')
    expect(result.workingDirectory).toEqual({
      'a.txt': 'v2',
      '.gitignore': '*.log\n',
    })
  })
})
