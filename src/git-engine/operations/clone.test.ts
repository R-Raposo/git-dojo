import { describe, expect, it } from 'vitest'
import { clone } from './clone'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function emptyLocalWithOrigin(): RepoState {
  return {
    ...createEmptyRepo(),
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

describe('clone', () => {
  it('copies history, checks out the default branch, and sets tracking refs', () => {
    const result = clone(emptyLocalWithOrigin())
    expect(Object.keys(result.commits).sort()).toEqual(['r1', 'r2'])
    expect(result.branches).toEqual({ main: 'r2' })
    expect(result.head).toEqual({ type: 'branch', branchName: 'main' })
    expect(result.workingDirectory).toEqual({ 'a.txt': 'a2\n' })
    expect(result.stagingArea).toEqual({ 'a.txt': 'a2\n' })
    expect(result.remoteTrackingBranches).toEqual({ 'origin/main': 'r2' })
  })

  it('is a no-op without origin, with local history, or with an empty origin', () => {
    const noRemote = createEmptyRepo()
    expect(clone(noRemote)).toBe(noRemote)
    const withHistory: RepoState = {
      ...emptyLocalWithOrigin(),
      commits: { c1: { id: 'c1', parents: [], message: 'local', timestamp: 1, tree: {} } },
      branches: { main: 'c1' },
    }
    expect(clone(withHistory)).toBe(withHistory)
    const emptyOrigin: RepoState = {
      ...createEmptyRepo(),
      remotes: { origin: { commits: {}, branches: {} } },
    }
    expect(clone(emptyOrigin)).toBe(emptyOrigin)
  })

  it('does not mutate the input', () => {
    const repo = emptyLocalWithOrigin()
    const before = structuredClone(repo)
    clone(repo)
    expect(repo).toEqual(before)
  })
})
