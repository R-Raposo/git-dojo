import { describe, expect, it } from 'vitest'
import { init } from './init'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('init', () => {
  it('preserves the existing working directory', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'readme.md': 'hello' },
    }
    const result = init(repo)
    expect(result.workingDirectory).toEqual({ 'readme.md': 'hello' })
  })

  it('resets commits, branches, and the staging area to empty', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'old', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
      stagingArea: { 'a.txt': 'staged' },
    }
    const result = init(repo)
    expect(result.commits).toEqual({})
    expect(result.branches).toEqual({})
    expect(result.stagingArea).toEqual({})
  })

  it('points HEAD at an unborn main branch by default', () => {
    const result = init(createEmptyRepo())
    expect(result.head).toEqual({ type: 'branch', branchName: 'main' })
  })

  it('points HEAD at a custom initial branch name when given one', () => {
    const result = init(createEmptyRepo(), 'trunk')
    expect(result.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })

  it('does not mutate the input repoState', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hi' },
    }
    const before = structuredClone(repo)
    init(repo)
    expect(repo).toEqual(before)
  })
})
