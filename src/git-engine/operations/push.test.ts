import { describe, expect, it } from 'vitest'
import { push } from './push'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function localAheadOfOrigin(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
      c2: { id: 'c2', parents: ['r1'], message: 'local work', timestamp: 2, tree: { 'a.txt': 'a2\n' } },
    },
    branches: { main: 'c2' },
    stagingArea: { 'a.txt': 'a2\n' },
    workingDirectory: { 'a.txt': 'a2\n' },
    remoteTrackingBranches: { 'origin/main': 'r1' },
    remotes: {
      origin: {
        commits: {
          r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
        },
        branches: { main: 'r1' },
      },
    },
  }
}

describe('push', () => {
  it('fast-forwards the remote branch and tracking ref', () => {
    const result = push(localAheadOfOrigin())
    expect(result.remotes['origin'].branches['main']).toBe('c2')
    expect(result.remotes['origin'].commits['c2']).toBeDefined()
    expect(result.remoteTrackingBranches['origin/main']).toBe('c2')
  })

  it('creates a remote branch that did not exist', () => {
    const repo = localAheadOfOrigin()
    const withBranch: RepoState = {
      ...repo,
      branches: { ...repo.branches, feature: 'c2' },
    }
    const result = push(withBranch, 'feature')
    expect(result.remotes['origin'].branches['feature']).toBe('c2')
  })

  it('is a no-op when up to date or rejected on divergence', () => {
    const upToDate = push(push(localAheadOfOrigin()))
    expect(push(upToDate)).toBe(upToDate)
    const repo = localAheadOfOrigin()
    const diverged: RepoState = {
      ...repo,
      remotes: {
        origin: {
          commits: {
            ...repo.remotes['origin'].commits,
            r3: { id: 'r3', parents: ['r1'], message: 'someone else', timestamp: 3, tree: { 'a.txt': 'a3\n' } },
          },
          branches: { main: 'r3' },
        },
      },
    }
    expect(push(diverged)).toBe(diverged)
  })

  it('does not mutate the input state or its remote', () => {
    const repo = localAheadOfOrigin()
    const before = structuredClone(repo)
    push(repo)
    expect(repo).toEqual(before)
  })
})
