import { describe, expect, it } from 'vitest'
import { diff } from './diff'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('diff', () => {
  it('returns an empty array when nothing has changed', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
      stagingArea: { 'a.txt': 'hello' },
    }
    expect(diff(repo)).toEqual([])
  })

  it('reports a modified file whose working content differs from staged content', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v2' },
      stagingArea: { 'a.txt': 'v1' },
    }
    expect(diff(repo)).toEqual([
      {
        path: 'a.txt',
        status: 'modified',
        workingContent: 'v2',
        stagedContent: 'v1',
      },
    ])
  })

  it('reports a removed file that is staged but missing from the working directory', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: {},
      stagingArea: { 'a.txt': 'v1' },
    }
    expect(diff(repo)).toEqual([
      {
        path: 'a.txt',
        status: 'removed',
        workingContent: undefined,
        stagedContent: 'v1',
      },
    ])
  })

  it('excludes untracked files (present in working directory but never staged)', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello', 'new.txt': 'brand new' },
      stagingArea: { 'a.txt': 'hello' },
    }
    expect(diff(repo)).toEqual([])
  })
})
