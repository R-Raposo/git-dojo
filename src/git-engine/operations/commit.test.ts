import { describe, expect, it } from 'vitest'
import { commit } from './commit'
import { add } from './add'
import { checkoutSide } from './checkoutSide'
import { cherryPick } from './cherryPick'
import { merge } from './merge'
import { pull } from './pull'
import { revert } from './revert'
import { createEmptyRepo } from '../createEmptyRepo'
import type { Head, RepoState } from '../types'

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

describe('commit: concluding a conflict', () => {
  // main: c1 -> c2 -> c3. side: c1 -> x. Every commit edits a.txt.
  function conflictProneRepo(head: Head = { type: 'branch', branchName: 'main' }): RepoState {
    return {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'one\n' } },
        c2: { id: 'c2', parents: ['c1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'two\n' } },
        c3: { id: 'c3', parents: ['c2'], message: 'third', timestamp: 3, tree: { 'a.txt': 'three\n' } },
        x: { id: 'x', parents: ['c1'], message: 'side', timestamp: 4, tree: { 'a.txt': 'side\n' } },
      },
      branches: { main: 'c3', side: 'x' },
      head,
      stagingArea: { 'a.txt': 'three\n' },
      workingDirectory: { 'a.txt': 'three\n' },
    }
  }

  function resolveWithTheirs(conflicted: RepoState): RepoState {
    expect(conflicted.mergeConflict).toBeDefined()
    return add(checkoutSide(conflicted, 'theirs', ['a.txt']), ['a.txt'])
  }

  const singleParentOperations = [
    { name: 'cherry-pick', start: (repo: RepoState) => cherryPick(repo, 'x'), theirs: 'side\n' },
    { name: 'revert', start: (repo: RepoState) => revert(repo, 'c2'), theirs: 'one\n' },
  ]

  it.each(singleParentOperations)(
    'concludes a $name on a branch as a one-parent commit',
    ({ start, theirs }) => {
      const result = commit(resolveWithTheirs(start(conflictProneRepo())), 'done')

      const tip = result.commits[result.branches['main']]
      expect(tip.parents).toEqual(['c3'])
      expect(tip.message).toBe('done')
      expect(tip.tree).toEqual({ 'a.txt': theirs })
      expect(result.branches['side']).toBe('x')
      expect(result.mergeConflict).toBeUndefined()
    },
  )

  it.each(singleParentOperations)(
    'concludes a $name on a detached HEAD by moving HEAD and no branch',
    ({ start, theirs }) => {
      const repo = conflictProneRepo({ type: 'detached', commitId: 'c3' })
      const result = commit(resolveWithTheirs(start(repo)), 'done')

      if (result.head.type !== 'detached') throw new Error('expected HEAD to stay detached')
      const tip = result.commits[result.head.commitId]
      expect(tip.parents).toEqual(['c3'])
      expect(tip.tree).toEqual({ 'a.txt': theirs })
      expect(result.workingDirectory).toEqual({ 'a.txt': theirs })
      expect(result.branches).toEqual({ main: 'c3', side: 'x' })
      expect(result.mergeConflict).toBeUndefined()
    },
  )

  it.each(singleParentOperations)(
    'refuses to conclude an unresolved $name on a detached HEAD',
    ({ start }) => {
      const conflicted = start(conflictProneRepo({ type: 'detached', commitId: 'c3' }))
      expect(commit(conflicted, 'too early')).toBe(conflicted)
    },
  )

  it('concludes a merge as a two-parent commit', () => {
    const result = commit(resolveWithTheirs(merge(conflictProneRepo(), 'side')), 'done')
    expect(result.commits[result.branches['main']].parents).toEqual(['c3', 'x'])
  })

  it('concludes a pull as a two-parent commit', () => {
    const repo = conflictProneRepo()
    const { c1, x } = repo.commits
    const withRemote: RepoState = {
      ...repo,
      remotes: { origin: { commits: { c1, x }, branches: { main: 'x' } } },
    }
    const result = commit(resolveWithTheirs(pull(withRemote)), 'done')
    expect(result.commits[result.branches['main']].parents).toEqual(['c3', 'x'])
  })
})
