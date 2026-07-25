import { describe, expect, it } from 'vitest'
import { status } from './status'
import { add } from './add'
import { commit } from './commit'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('status', () => {
  it('returns an empty map for a fresh empty repo', () => {
    expect(status(createEmptyRepo())).toEqual({})
  })

  it('marks a new file with no staged or committed history as untracked', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    expect(status(repo)).toEqual({ 'a.txt': 'untracked' })
  })

  it('marks a newly staged file (not yet committed) as staged', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    repo = add(repo, ['a.txt'])
    expect(status(repo)).toEqual({ 'a.txt': 'staged' })
  })

  it('marks a clean, committed file as committed', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    expect(status(repo)).toEqual({ 'a.txt': 'committed' })
  })

  it('marks a committed file edited again in the working directory as modified', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    expect(status(repo)).toEqual({ 'a.txt': 'modified' })
  })

  it('marks a staged edit to an already-committed file as staged', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    repo = add(repo, ['a.txt'])
    expect(status(repo)).toEqual({ 'a.txt': 'staged' })
  })
})

describe('status: .gitignore', () => {
  it('excludes an untracked file matched by .gitignore', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { '.gitignore': '*.log\n', 'debug.log': 'oops', 'menu.txt': 'latte' },
    }
    expect(status(repo)).toEqual({
      '.gitignore': 'untracked',
      'menu.txt': 'untracked',
    })
  })

  it('still reports an ignored-pattern file if it was already staged or committed', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'debug.log': 'v1' },
    }
    repo = add(repo, ['debug.log'])
    repo = commit(repo, 'force-added before .gitignore existed')
    repo = {
      ...repo,
      workingDirectory: { ...repo.workingDirectory, '.gitignore': '*.log\n', 'debug.log': 'v2' },
    }
    expect(status(repo)).toEqual({ '.gitignore': 'untracked', 'debug.log': 'modified' })
  })
})
