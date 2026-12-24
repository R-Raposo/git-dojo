import { describe, expect, it } from 'vitest'
import { branch } from './branch'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithOneCommit(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a' } },
    },
    branches: { main: 'c1' },
    stagingArea: { 'a.txt': 'a' },
    workingDirectory: { 'a.txt': 'a' },
  }
}

describe('branch', () => {
  it('creates a branch at the current HEAD commit without switching', () => {
    const repo = repoWithOneCommit()
    const result = branch(repo, 'feature')
    expect(result.branches).toEqual({ main: 'c1', feature: 'c1' })
    expect(result.head).toEqual({ type: 'branch', branchName: 'main' })
  })

  it('is a no-op when the branch already exists', () => {
    const repo = repoWithOneCommit()
    expect(branch(repo, 'main')).toBe(repo)
  })

  it('is a no-op for an empty name', () => {
    const repo = repoWithOneCommit()
    expect(branch(repo, '')).toBe(repo)
  })

  it('is a no-op before the first commit', () => {
    const repo = createEmptyRepo()
    expect(branch(repo, 'feature')).toBe(repo)
  })

  it('is a no-op during a merge conflict', () => {
    const repo: RepoState = {
      ...repoWithOneCommit(),
      mergeConflict: { operation: 'merge', theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: [] },
    }
    expect(branch(repo, 'feature')).toBe(repo)
  })

  it('shares untouched fields and does not mutate the input', () => {
    const repo = repoWithOneCommit()
    const before = structuredClone(repo)
    const result = branch(repo, 'feature')
    expect(result.commits).toBe(repo.commits)
    expect(result.workingDirectory).toBe(repo.workingDirectory)
    expect(repo).toEqual(before)
  })
})
