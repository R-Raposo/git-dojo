import { describe, expect, it } from 'vitest'
import { listTags } from './listTags'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('listTags', () => {
  it('lists tags sorted by name', () => {
    const repo: RepoState = { ...createEmptyRepo(), tags: { v2: 'c2', v1: 'c1' } }
    expect(listTags(repo)).toEqual([
      { name: 'v1', commitId: 'c1' },
      { name: 'v2', commitId: 'c2' },
    ])
  })

  it('returns an empty list when tags is absent', () => {
    expect(listTags(createEmptyRepo())).toEqual([])
  })
})
