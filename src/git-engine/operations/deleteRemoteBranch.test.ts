import { describe, expect, it } from 'vitest'
import { deleteRemoteBranch } from './deleteRemoteBranch'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithRemoteBranch(): RepoState {
  return {
    ...createEmptyRepo(),
    branches: { main: 'c1' },
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
    },
    remoteTrackingBranches: { 'origin/main': 'c1', 'origin/feature-x': 'c1' },
    remotes: {
      origin: {
        commits: {
          c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
        },
        branches: { main: 'c1', 'feature-x': 'c1' },
      },
    },
  }
}

describe('deleteRemoteBranch', () => {
  it('removes the branch from the remote and its tracking ref', () => {
    const result = deleteRemoteBranch(repoWithRemoteBranch(), 'feature-x')
    expect(result.remotes['origin'].branches).toEqual({ main: 'c1' })
    expect(result.remoteTrackingBranches).toEqual({ 'origin/main': 'c1' })
  })

  it('leaves origin.commits untouched (no GC modeling)', () => {
    const result = deleteRemoteBranch(repoWithRemoteBranch(), 'feature-x')
    expect(result.remotes['origin'].commits).toEqual({
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
    })
  })

  it('leaves local branches, commits, and HEAD untouched', () => {
    const repo = repoWithRemoteBranch()
    const result = deleteRemoteBranch(repo, 'feature-x')
    expect(result.branches).toBe(repo.branches)
    expect(result.commits).toBe(repo.commits)
    expect(result.head).toBe(repo.head)
  })

  it('is a no-op when no remote named origin exists', () => {
    const repo: RepoState = { ...createEmptyRepo(), remotes: {} }
    expect(deleteRemoteBranch(repo, 'feature-x')).toBe(repo)
  })

  it('is a no-op when the branch does not exist on origin', () => {
    const repo = repoWithRemoteBranch()
    expect(deleteRemoteBranch(repo, 'nonexistent')).toBe(repo)
  })

  it('does not mutate the input state or its remote', () => {
    const repo = repoWithRemoteBranch()
    const before = structuredClone(repo)
    deleteRemoteBranch(repo, 'feature-x')
    expect(repo).toEqual(before)
  })
})
