import { describe, expect, it } from 'vitest'
import { fetch } from './fetch'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function localBehindOrigin(): RepoState {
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

describe('fetch', () => {
  it('unions commits and moves tracking refs without touching local branches', () => {
    const repo = localBehindOrigin()
    const result = fetch(repo)
    expect(Object.keys(result.commits).sort()).toEqual(['r1', 'r2'])
    expect(result.remoteTrackingBranches).toEqual({ 'origin/main': 'r2' })
    expect(result.branches).toEqual({ main: 'r1' })
    expect(result.workingDirectory).toBe(repo.workingDirectory)
  })

  it('is a no-op without origin', () => {
    const repo = createEmptyRepo()
    expect(fetch(repo)).toBe(repo)
  })

  it('does not mutate the input', () => {
    const repo = localBehindOrigin()
    const before = structuredClone(repo)
    fetch(repo)
    expect(repo).toEqual(before)
  })
})
