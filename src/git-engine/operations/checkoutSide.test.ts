import { describe, expect, it } from 'vitest'
import { checkoutSide } from './checkoutSide'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

const MARKERS = '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> other\n'

function conflictedRepo(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      base: { id: 'base', parents: [], message: 'base', timestamp: 1, tree: { 'a.txt': 'base\n' } },
      ours: { id: 'ours', parents: ['base'], message: 'ours', timestamp: 2, tree: { 'a.txt': 'ours\n' } },
      theirs: { id: 'theirs', parents: ['base'], message: 'theirs', timestamp: 3, tree: { 'a.txt': 'theirs\n' } },
    },
    branches: { main: 'ours', other: 'theirs' },
    stagingArea: {},
    workingDirectory: { 'a.txt': MARKERS },
    mergeConflict: {
      operation: 'merge',
      theirBranchName: 'other',
      theirCommitId: 'theirs',
      conflictedPaths: ['a.txt'],
    },
  }
}

describe('checkoutSide', () => {
  it('replaces working content with our side', () => {
    const result = checkoutSide(conflictedRepo(), 'ours', ['a.txt'])
    expect(result.workingDirectory['a.txt']).toBe('ours\n')
  })

  it('replaces working content with their side', () => {
    const result = checkoutSide(conflictedRepo(), 'theirs', ['a.txt'])
    expect(result.workingDirectory['a.txt']).toBe('theirs\n')
  })

  it('does not touch the staging area', () => {
    const repo = conflictedRepo()
    const result = checkoutSide(repo, 'theirs', ['a.txt'])
    expect(result.stagingArea).toBe(repo.stagingArea)
  })

  it('ignores paths that are not conflicted', () => {
    const repo: RepoState = {
      ...conflictedRepo(),
      workingDirectory: { 'a.txt': MARKERS, 'b.txt': 'clean\n' },
    }
    const result = checkoutSide(repo, 'ours', ['b.txt'])
    expect(result.workingDirectory['b.txt']).toBe('clean\n')
  })

  it('is a no-op without a merge conflict', () => {
    const repo: RepoState = { ...conflictedRepo(), mergeConflict: undefined }
    expect(checkoutSide(repo, 'ours', ['a.txt'])).toBe(repo)
  })

  it('does not mutate the input', () => {
    const repo = conflictedRepo()
    const before = structuredClone(repo)
    checkoutSide(repo, 'theirs', ['a.txt'])
    expect(repo).toEqual(before)
  })
})
