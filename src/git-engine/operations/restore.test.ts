import { describe, expect, it } from 'vitest'
import { restore } from './restore'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithBaselineCommit(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: {
        id: 'c1',
        parents: [],
        message: 'baseline',
        timestamp: 1,
        tree: { 'menu.txt': 'v1' },
      },
    },
    branches: { main: 'c1' },
    stagingArea: { 'menu.txt': 'v1' },
    workingDirectory: { 'menu.txt': 'v1' },
  }
}

describe('restore', () => {
  it('reverts a staged modification back to the HEAD content', () => {
    const repo: RepoState = {
      ...repoWithBaselineCommit(),
      stagingArea: { 'menu.txt': 'v2' },
      workingDirectory: { 'menu.txt': 'v2' },
    }
    const result = restore(repo, ['menu.txt'])
    expect(result.stagingArea).toEqual({ 'menu.txt': 'v1' })
  })

  it('removes a newly staged file that is not in the HEAD commit', () => {
    const repo: RepoState = {
      ...repoWithBaselineCommit(),
      stagingArea: { 'menu.txt': 'v1', 'specials.txt': 's1' },
      workingDirectory: { 'menu.txt': 'v1', 'specials.txt': 's1' },
    }
    const result = restore(repo, ['specials.txt'])
    expect(result.stagingArea).toEqual({ 'menu.txt': 'v1' })
  })

  it('removes any staged path when the branch has no commits yet', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'a' },
      stagingArea: { 'a.txt': 'a' },
    }
    const result = restore(repo, ['a.txt'])
    expect(result.stagingArea).toEqual({})
  })

  it('ignores a path that is in neither the staging area nor HEAD', () => {
    const repo = repoWithBaselineCommit()
    const result = restore(repo, ['missing.txt'])
    expect(result.stagingArea).toEqual({ 'menu.txt': 'v1' })
  })

  it('leaves the working directory untouched, by identity', () => {
    const repo: RepoState = {
      ...repoWithBaselineCommit(),
      stagingArea: { 'menu.txt': 'v2' },
      workingDirectory: { 'menu.txt': 'v3' },
    }
    const result = restore(repo, ['menu.txt'])
    expect(result.workingDirectory).toBe(repo.workingDirectory)
  })

  it('shares untouched fields with the input state', () => {
    const repo = repoWithBaselineCommit()
    const result = restore(repo, ['menu.txt'])
    expect(result.commits).toBe(repo.commits)
    expect(result.branches).toBe(repo.branches)
  })

  it('does not mutate the input repoState', () => {
    const repo: RepoState = {
      ...repoWithBaselineCommit(),
      stagingArea: { 'menu.txt': 'v2' },
    }
    const before = structuredClone(repo)
    restore(repo, ['menu.txt'])
    expect(repo).toEqual(before)
  })
})
