import { describe, expect, it } from 'vitest'
import { amend } from './amend'
import { add } from './add'
import { commit } from './commit'
import { checkout } from './checkout'
import { branch } from './branch'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('amend', () => {
  it('is a no-op when there are no commits yet', () => {
    const repo = createEmptyRepo()
    const result = amend(repo, 'msg')
    expect(result).toBe(repo)
  })

  it('is a no-op when repoState.mergeConflict is set', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first commit')

    const repoWithConflict: RepoState = {
      ...repo,
      mergeConflict: {
        operation: 'merge',
        theirBranchName: 'other',
        theirCommitId: 'fake-id',
        conflictedPaths: ['a.txt'],
      },
    }

    const result = amend(repoWithConflict, 'new message')
    expect(result).toBe(repoWithConflict)
  })

  it('performs a message-only amend when nothing has been staged', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'original message')
    const oldTipId = repo.branches['main']

    const result = amend(repo, 'new message')

    const newTipId = result.branches['main']
    expect(newTipId).not.toBe(oldTipId)
    expect(result.commits[newTipId].message).toBe('new message')
    expect(result.commits[newTipId].tree).toEqual({ 'a.txt': 'v1' })
    expect(result.commits[newTipId].parents).toEqual([])
    expect(result.commits[oldTipId]).toBeDefined()
  })

  it('performs a tree-amend with no message change', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'original message')
    const oldTipId = repo.branches['main']
    const originalMessage = repo.commits[oldTipId].message

    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    repo = add(repo, ['a.txt'])

    const result = amend(repo)

    const newTipId = result.branches['main']
    expect(newTipId).not.toBe(oldTipId)
    expect(result.commits[newTipId].tree).toEqual({ 'a.txt': 'v2' })
    expect(result.commits[newTipId].message).toBe(originalMessage)
    expect(result.commits[newTipId].parents).toEqual([])
  })

  it('amends a non-root commit while preserving parent references', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first commit')
    const firstCommitId = repo.branches['main']

    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'second commit')
    const secondCommitId = repo.branches['main']

    const result = amend(repo, 'amended second commit')

    const newTipId = result.branches['main']
    expect(newTipId).not.toBe(secondCommitId)
    expect(result.commits[newTipId].parents).toEqual([firstCommitId])
  })

  it('amends on a detached HEAD without moving any branch', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first commit')
    const commitId = repo.branches['main']

    repo = checkout(repo, commitId)
    expect(repo.head.type).toBe('detached')
    const oldDetachedCommitId = repo.head.type === 'detached' ? repo.head.commitId : undefined

    const result = amend(repo, 'amended on detached HEAD')

    expect(result.head.type).toBe('detached')
    expect(result.head.type === 'detached' && result.head.commitId).not.toBe(oldDetachedCommitId)
    expect(result.branches['main']).toBe(commitId)
  })

  it('leaves other branches pointing at the old tip after amending', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first commit')
    const tipId = repo.branches['main']

    repo = branch(repo, 'other')
    expect(repo.branches['other']).toBe(tipId)

    const result = amend(repo, 'amended on main')

    const newMainTipId = result.branches['main']
    expect(newMainTipId).not.toBe(tipId)
    expect(result.branches['other']).toBe(tipId)
  })
})
