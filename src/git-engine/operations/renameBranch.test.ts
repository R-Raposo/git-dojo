import { describe, expect, it } from 'vitest'
import type { RepoState } from '../types'
import { createEmptyRepo } from '../createEmptyRepo'
import { commit } from './commit'
import { add } from './add'
import { branch } from './branch'
import { renameBranch } from './renameBranch'

function repoWithTwoBranches() {
  let repo = createEmptyRepo()
  repo = { ...repo, workingDirectory: { 'a.txt': 'hello' } }
  repo = add(repo, ['a.txt'])
  repo = commit(repo, 'first commit')
  repo = branch(repo, 'feature')
  return repo
}

describe('renameBranch', () => {
  it('renames a non-current branch, preserving its commit', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'feature', 'feature-renamed')
    expect(next.branches).not.toHaveProperty('feature')
    expect(next.branches['feature-renamed']).toBe(repo.branches.feature)
  })

  it('renames the current branch and updates HEAD to follow it', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'main', 'trunk')
    expect(next.branches).not.toHaveProperty('main')
    expect(next.branches.trunk).toBe(repo.branches.main)
    expect(next.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })

  it('leaves HEAD untouched when renaming a branch HEAD is not on', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'feature', 'feature-renamed')
    expect(next.head).toBe(repo.head)
  })

  it('is a no-op when oldName does not exist', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'nonexistent', 'whatever')
    expect(next).toBe(repo)
  })

  it('is a no-op when newName already exists', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'feature', 'main')
    expect(next).toBe(repo)
  })

  it('is a no-op when oldName and newName are the same', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'feature', 'feature')
    expect(next).toBe(repo)
  })

  it('is a no-op when newName is empty', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'feature', '')
    expect(next).toBe(repo)
  })

  it('is a no-op during an unresolved merge conflict', () => {
    const repo: RepoState = { ...repoWithTwoBranches(), mergeConflict: { operation: 'merge', theirBranchName: 'feature', theirCommitId: 'x', conflictedPaths: ['a.txt'] } }
    const next = renameBranch(repo, 'feature', 'feature-renamed')
    expect(next).toBe(repo)
  })

  it('does not touch remoteTrackingBranches', () => {
    let repo = repoWithTwoBranches()
    repo = { ...repo, remoteTrackingBranches: { 'origin/feature': repo.branches.feature } }
    const next = renameBranch(repo, 'feature', 'feature-renamed')
    expect(next.remoteTrackingBranches).toBe(repo.remoteTrackingBranches)
  })
})
