import { describe, expect, it } from 'vitest'
import { listBranches } from './listBranches'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('listBranches', () => {
  it('lists branches sorted by name, marking the current one', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      branches: { main: 'c1', feature: 'c1' },
    }
    expect(listBranches(repo)).toEqual([
      { name: 'feature', isCurrent: false },
      { name: 'main', isCurrent: true },
    ])
  })

  it('marks nothing current on a detached HEAD', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      branches: { main: 'c1' },
      head: { type: 'detached', commitId: 'c1' },
    }
    expect(listBranches(repo)).toEqual([{ name: 'main', isCurrent: false }])
  })

  it('returns an empty list for a repo with no branches', () => {
    expect(listBranches(createEmptyRepo())).toEqual([])
  })
})
