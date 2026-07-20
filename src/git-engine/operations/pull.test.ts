import { describe, expect, it } from 'vitest'
import { pull } from './pull'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function localBehind(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
    },
    branches: { main: 'r1' },
    stagingArea: { 'a.txt': 'a1\n' },
    workingDirectory: { 'a.txt': 'a1\n' },
    remoteTrackingBranches: { 'origin/main': 'r1' },
    remotes: {
      origin: {
        commits: {
          r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
          r2: { id: 'r2', parents: ['r1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'a2\n' } },
        },
        branches: { main: 'r2' },
      },
    },
  }
}

describe('pull', () => {
  it('fetches and fast-forwards the current branch', () => {
    const result = pull(localBehind())
    expect(result.branches['main']).toBe('r2')
    expect(result.workingDirectory).toEqual({ 'a.txt': 'a2\n' })
    expect(result.remoteTrackingBranches['origin/main']).toBe('r2')
  })

  it('merges divergent history, conflicting when both changed the same file', () => {
    const repo = localBehind()
    const diverged: RepoState = {
      ...repo,
      commits: {
        ...repo.commits,
        c2: { id: 'c2', parents: ['r1'], message: 'local', timestamp: 3, tree: { 'a.txt': 'local\n' } },
      },
      branches: { main: 'c2' },
      stagingArea: { 'a.txt': 'local\n' },
      workingDirectory: { 'a.txt': 'local\n' },
    }
    const result = pull(diverged)
    expect(result.mergeConflict).toBeDefined()
    expect(result.mergeConflict?.theirBranchName).toBe('origin/main')
    expect(result.mergeConflict?.conflictedPaths).toEqual(['a.txt'])
  })

  it('only fetches when origin does not know the current branch', () => {
    const repo = localBehind()
    const onFeature: RepoState = {
      ...repo,
      branches: { ...repo.branches, feature: 'r1' },
      head: { type: 'branch', branchName: 'feature' },
    }
    const result = pull(onFeature)
    expect(result.branches['feature']).toBe('r1')
    expect(result.remoteTrackingBranches['origin/main']).toBe('r2')
  })

  it('is a no-op without origin and does not mutate the input', () => {
    const empty = createEmptyRepo()
    expect(pull(empty)).toBe(empty)
    const repo = localBehind()
    const before = structuredClone(repo)
    pull(repo)
    expect(repo).toEqual(before)
  })
})
