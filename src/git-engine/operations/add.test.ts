import { describe, expect, it } from 'vitest'
import { add } from './add'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('add', () => {
  it('stages an untracked file', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    const result = add(repo, ['a.txt'])
    expect(result.stagingArea).toEqual({ 'a.txt': 'hello' })
  })

  it('stages the new content of an already-staged, further-modified file', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v2' },
      stagingArea: { 'a.txt': 'v1' },
    }
    const result = add(repo, ['a.txt'])
    expect(result.stagingArea).toEqual({ 'a.txt': 'v2' })
  })

  it('stages multiple files in one call', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'a', 'b.txt': 'b' },
    }
    const result = add(repo, ['a.txt', 'b.txt'])
    expect(result.stagingArea).toEqual({ 'a.txt': 'a', 'b.txt': 'b' })
  })

  it('ignores a path that does not exist in the working directory', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    const result = add(repo, ['missing.txt'])
    expect(result.stagingArea).toEqual({})
  })

  it('leaves the working directory unchanged', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    const result = add(repo, ['a.txt'])
    expect(result.workingDirectory).toEqual({ 'a.txt': 'hello' })
  })

  it('does not mutate the input repoState', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    const before = structuredClone(repo)
    add(repo, ['a.txt'])
    expect(repo).toEqual(before)
  })
})
