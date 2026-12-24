import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../createEmptyRepo'
import type { Commit, FileTree, RepoState } from '../types'
import { diffCommit } from './diffCommit'

function commitOf(id: string, parents: string[], tree: FileTree): Commit {
  return { id, parents, message: id, timestamp: 1, tree }
}

function repoOf(...commits: Commit[]): RepoState {
  return {
    ...createEmptyRepo(),
    commits: Object.fromEntries(commits.map((commit) => [commit.id, commit])),
  }
}

describe('diffCommit', () => {
  it('classifies files against the parent, sorted by path, omitting unchanged ones', () => {
    const repo = repoOf(
      commitOf('c1', [], { 'b.txt': 'v1', 'c.txt': 'gone', 'same.txt': 'x' }),
      commitOf('c2', ['c1'], {
        'b.txt': 'v2',
        'a.txt': 'new',
        'same.txt': 'x',
      }),
    )
    expect(diffCommit(repo, 'c2')).toEqual([
      { path: 'a.txt', status: 'added' },
      { path: 'b.txt', status: 'modified' },
      { path: 'c.txt', status: 'deleted' },
    ])
  })

  it('treats every file in a root commit as added', () => {
    const repo = repoOf(commitOf('c1', [], { 'a.txt': 'x' }))
    expect(diffCommit(repo, 'c1')).toEqual([{ path: 'a.txt', status: 'added' }])
  })

  it('distinguishes an empty file from a missing one', () => {
    const repo = repoOf(
      commitOf('c1', [], { 'emptied.txt': 'x', 'removed.txt': '' }),
      commitOf('c2', ['c1'], { 'emptied.txt': '', 'created.txt': '' }),
    )
    expect(diffCommit(repo, 'c2')).toEqual([
      { path: 'created.txt', status: 'added' },
      { path: 'emptied.txt', status: 'modified' },
      { path: 'removed.txt', status: 'deleted' },
    ])
  })

  it('compares a merge commit with its first parent only', () => {
    const repo = repoOf(
      commitOf('ours', [], { 'a.txt': 'ours' }),
      commitOf('theirs', [], { 'a.txt': 'theirs', 'b.txt': 'b' }),
      commitOf('merge', ['ours', 'theirs'], { 'a.txt': 'ours', 'b.txt': 'b' }),
    )
    expect(diffCommit(repo, 'merge')).toEqual([
      { path: 'b.txt', status: 'added' },
    ])
  })

  it('returns no changes for a commit identical to its parent', () => {
    const repo = repoOf(
      commitOf('c1', [], { 'a.txt': 'x' }),
      commitOf('c2', ['c1'], { 'a.txt': 'x' }),
    )
    expect(diffCommit(repo, 'c2')).toEqual([])
  })

  it('returns no changes for an unknown commit', () => {
    expect(diffCommit(createEmptyRepo(), 'nope')).toEqual([])
  })
})
