import { describe, expect, it } from 'vitest'
import { tag } from './tag'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithTwoCommits(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a' } },
      c2: { id: 'c2', parents: ['c1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'b' } },
    },
    branches: { main: 'c2', other: 'c1' },
    stagingArea: { 'a.txt': 'b' },
    workingDirectory: { 'a.txt': 'b' },
  }
}

describe('tag', () => {
  it('tags the current HEAD commit when no target is given', () => {
    const repo = repoWithTwoCommits()
    const result = tag(repo, 'v1')
    expect(result.tags).toEqual({ v1: 'c2' })
  })

  it('tags a specific commit id when given as the target', () => {
    const repo = repoWithTwoCommits()
    const result = tag(repo, 'v0', 'c1')
    expect(result.tags).toEqual({ v0: 'c1' })
  })

  it('resolves a branch name target to that branch\'s tip commit', () => {
    const repo = repoWithTwoCommits()
    const result = tag(repo, 'stable', 'other')
    expect(result.tags).toEqual({ stable: 'c1' })
  })

  it('is additive across multiple tags', () => {
    let repo = tag(repoWithTwoCommits(), 'v1')
    repo = tag(repo, 'v0', 'c1')
    expect(repo.tags).toEqual({ v1: 'c2', v0: 'c1' })
  })

  it('allows a tag name that collides with a branch name (separate namespaces)', () => {
    const repo = repoWithTwoCommits()
    const result = tag(repo, 'main')
    expect(result.tags).toEqual({ main: 'c2' })
    expect(result.branches).toEqual({ main: 'c2', other: 'c1' })
  })

  it('is a no-op when the tag already exists', () => {
    const repo = tag(repoWithTwoCommits(), 'v1')
    expect(tag(repo, 'v1', 'c1')).toBe(repo)
  })

  it('is a no-op for an empty name', () => {
    const repo = repoWithTwoCommits()
    expect(tag(repo, '')).toBe(repo)
  })

  it('is a no-op for an unresolvable target', () => {
    const repo = repoWithTwoCommits()
    expect(tag(repo, 'v1', 'nope')).toBe(repo)
  })

  it('is a no-op before the first commit', () => {
    const repo = createEmptyRepo()
    expect(tag(repo, 'v1')).toBe(repo)
  })

  it('is a no-op during a merge conflict', () => {
    const repo: RepoState = {
      ...repoWithTwoCommits(),
      mergeConflict: { operation: 'merge', theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: [] },
    }
    expect(tag(repo, 'v1')).toBe(repo)
  })

  it('shares untouched fields and does not mutate the input', () => {
    const repo = repoWithTwoCommits()
    const before = structuredClone(repo)
    const result = tag(repo, 'v1')
    expect(result.commits).toBe(repo.commits)
    expect(result.branches).toBe(repo.branches)
    expect(result.workingDirectory).toBe(repo.workingDirectory)
    expect(repo).toEqual(before)
  })
})
