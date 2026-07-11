import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from './createEmptyRepo'

describe('createEmptyRepo', () => {
  it('returns a repo with no commits and no branches', () => {
    const repo = createEmptyRepo()
    expect(repo.commits).toEqual({})
    expect(repo.branches).toEqual({})
  })

  it('points HEAD at an unborn main branch', () => {
    const repo = createEmptyRepo()
    expect(repo.head).toEqual({ type: 'branch', branchName: 'main' })
  })

  it('has an empty working directory and staging area', () => {
    const repo = createEmptyRepo()
    expect(repo.workingDirectory).toEqual({})
    expect(repo.stagingArea).toEqual({})
  })

  it('has no remotes or remote-tracking branches', () => {
    const repo = createEmptyRepo()
    expect(repo.remotes).toEqual({})
    expect(repo.remoteTrackingBranches).toEqual({})
  })

  it('returns a fresh object on each call, not shared mutable state', () => {
    const repoA = createEmptyRepo()
    const repoB = createEmptyRepo()
    repoA.branches['main'] = 'abc123'
    expect(repoB.branches).toEqual({})
  })

  it('points HEAD at a custom initial branch name when given one', () => {
    const repo = createEmptyRepo('trunk')
    expect(repo.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })
})
