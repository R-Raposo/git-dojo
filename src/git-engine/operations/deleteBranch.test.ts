import { describe, expect, it } from 'vitest'
import type { RepoState } from '../types'
import { createEmptyRepo } from '../createEmptyRepo'
import { commit } from './commit'
import { add } from './add'
import { branch } from './branch'
import { checkout } from './checkout'
import { deleteBranch } from './deleteBranch'

function repoWithTwoBranches() {
  let repo = createEmptyRepo()
  repo = { ...repo, workingDirectory: { 'a.txt': 'hello' } }
  repo = add(repo, ['a.txt'])
  repo = commit(repo, 'first commit')
  repo = branch(repo, 'feature')
  return repo
}

describe('deleteBranch', () => {
  it('removes an existing, non-current branch', () => {
    const repo = repoWithTwoBranches()
    const next = deleteBranch(repo, 'feature')
    expect(next.branches).not.toHaveProperty('feature')
    expect(next.branches).toHaveProperty('main')
  })

  it('is a no-op when the branch does not exist', () => {
    const repo = repoWithTwoBranches()
    const next = deleteBranch(repo, 'nonexistent')
    expect(next).toBe(repo)
  })

  it('is a no-op when deleting the branch HEAD currently points at', () => {
    const repo = repoWithTwoBranches()
    const next = deleteBranch(repo, 'main')
    expect(next).toBe(repo)
  })

  it('is a no-op when deleting the checked-out feature branch', () => {
    let repo = repoWithTwoBranches()
    repo = checkout(repo, 'feature')
    const next = deleteBranch(repo, 'feature')
    expect(next).toBe(repo)
  })

  it('is a no-op during an unresolved merge conflict', () => {
    const repo: RepoState = { ...repoWithTwoBranches(), mergeConflict: { operation: 'merge', theirBranchName: 'feature', theirCommitId: 'x', conflictedPaths: ['a.txt'] } }
    const next = deleteBranch(repo, 'feature')
    expect(next).toBe(repo)
  })

  it('does not touch remoteTrackingBranches with the same base name', () => {
    let repo = repoWithTwoBranches()
    repo = { ...repo, remoteTrackingBranches: { 'origin/feature': repo.branches.feature } }
    const next = deleteBranch(repo, 'feature')
    expect(next.remoteTrackingBranches).toBe(repo.remoteTrackingBranches)
  })

  it('does not touch remotes', () => {
    let repo = repoWithTwoBranches()
    repo = { ...repo, remotes: { origin: { commits: {}, branches: {} } } }
    const next = deleteBranch(repo, 'feature')
    expect(next.remotes).toBe(repo.remotes)
  })

  it('leaves other RepoState fields structurally shared', () => {
    const repo = repoWithTwoBranches()
    const next = deleteBranch(repo, 'feature')
    expect(next.commits).toBe(repo.commits)
    expect(next.head).toBe(repo.head)
    expect(next.workingDirectory).toBe(repo.workingDirectory)
  })
})
