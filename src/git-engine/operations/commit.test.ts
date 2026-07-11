import { describe, expect, it } from 'vitest'
import { commit } from './commit'
import { add } from './add'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('commit', () => {
  it('does nothing when there is nothing staged', () => {
    const repo = createEmptyRepo()
    const result = commit(repo, 'empty commit attempt')
    expect(result).toEqual(repo)
    expect(Object.keys(result.commits)).toHaveLength(0)
  })

  it('creates a root commit with no parents from staged content', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    repo = add(repo, ['a.txt'])
    const result = commit(repo, 'first commit')

    const commitIds = Object.keys(result.commits)
    expect(commitIds).toHaveLength(1)
    const newCommit = result.commits[commitIds[0]]
    expect(newCommit.parents).toEqual([])
    expect(newCommit.message).toBe('first commit')
    expect(newCommit.tree).toEqual({ 'a.txt': 'hello' })
    expect(result.branches['main']).toBe(newCommit.id)
  })

  it('creates a second commit whose parent is the previous commit', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    const firstCommitId = repo.branches['main']

    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    repo = add(repo, ['a.txt'])
    const result = commit(repo, 'second')

    const secondCommitId = result.branches['main']
    expect(secondCommitId).not.toBe(firstCommitId)
    expect(result.commits[secondCommitId].parents).toEqual([firstCommitId])
    expect(Object.keys(result.commits)).toHaveLength(2)
  })

  it('does not clear the staging area after committing', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    repo = add(repo, ['a.txt'])
    const result = commit(repo, 'first commit')
    expect(result.stagingArea).toEqual({ 'a.txt': 'hello' })
  })

  it('is a no-op on a second call with no further changes', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first commit')
    const result = commit(repo, 'second attempt, nothing changed')
    expect(result).toEqual(repo)
    expect(Object.keys(result.commits)).toHaveLength(1)
  })

  it('updates HEAD.commitId directly on a detached HEAD, without moving the branch', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    const firstCommitId = repo.branches['main']

    repo = {
      ...repo,
      head: { type: 'detached', commitId: firstCommitId },
      workingDirectory: { 'a.txt': 'v2' },
    }
    repo = add(repo, ['a.txt'])
    const result = commit(repo, 'detached commit')

    expect(result.head.type).toBe('detached')
    expect(result.head).not.toEqual({
      type: 'detached',
      commitId: firstCommitId,
    })
    expect(result.branches['main']).toBe(firstCommitId)
  })

  it('does not mutate the input repoState', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    repo = add(repo, ['a.txt'])
    const before = structuredClone(repo)
    commit(repo, 'first commit')
    expect(repo).toEqual(before)
  })
})
