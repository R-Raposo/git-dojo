import { describe, expect, it } from 'vitest'
import { listRemotes } from './listRemotes'
import { remoteAdd } from './remoteAdd'
import { createEmptyRepo } from '../createEmptyRepo'

describe('remoteAdd / listRemotes', () => {
  it('registers an empty remote', () => {
    const result = remoteAdd(createEmptyRepo(), 'origin')
    expect(result.remotes['origin']).toEqual({ commits: {}, branches: {} })
  })

  it('is a no-op for duplicates and empty names', () => {
    const repo = remoteAdd(createEmptyRepo(), 'origin')
    expect(remoteAdd(repo, 'origin')).toBe(repo)
    expect(remoteAdd(repo, '')).toBe(repo)
  })

  it('lists remote names sorted', () => {
    let repo = remoteAdd(createEmptyRepo(), 'upstream')
    repo = remoteAdd(repo, 'origin')
    expect(listRemotes(repo)).toEqual(['origin', 'upstream'])
  })

  it('does not mutate the input', () => {
    const repo = createEmptyRepo()
    const before = structuredClone(repo)
    remoteAdd(repo, 'origin')
    expect(repo).toEqual(before)
  })
})
