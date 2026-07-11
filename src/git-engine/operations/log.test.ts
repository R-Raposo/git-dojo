import { describe, expect, it } from 'vitest'
import { log } from './log'
import { add } from './add'
import { commit } from './commit'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('log', () => {
  it('returns an empty array for a repo with no commits', () => {
    expect(log(createEmptyRepo())).toEqual([])
  })

  it('returns a single commit for a repo with one commit', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')

    const result = log(repo)
    expect(result).toHaveLength(1)
    expect(result[0].message).toBe('first')
  })

  it('returns commits newest-first for a repo with multiple commits', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'second')

    const result = log(repo)
    expect(result.map((c) => c.message)).toEqual(['second', 'first'])
  })

  it('walks from the detached commit when HEAD is detached', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    const firstCommitId = repo.branches['main']

    repo = { ...repo, head: { type: 'detached', commitId: firstCommitId } }
    const result = log(repo)
    expect(result.map((c) => c.message)).toEqual(['first'])
  })
})
