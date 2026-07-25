import { describe, expect, it } from 'vitest'
import { isIgnored } from './isIgnored'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithGitignore(gitignoreContent: string, extraFiles: Record<string, string> = {}) {
  const repo: RepoState = {
    ...createEmptyRepo(),
    workingDirectory: { '.gitignore': gitignoreContent, ...extraFiles },
  }
  return repo
}

describe('isIgnored', () => {
  it('returns false when there is no .gitignore in the working directory', () => {
    const repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hi' } }
    expect(isIgnored(repo, 'a.txt')).toBe(false)
  })

  it('matches an exact filename pattern', () => {
    const repo = repoWithGitignore('secrets.txt\n')
    expect(isIgnored(repo, 'secrets.txt')).toBe(true)
    expect(isIgnored(repo, 'other.txt')).toBe(false)
  })

  it('matches an exact path pattern by basename at any depth', () => {
    const repo = repoWithGitignore('secrets.txt\n')
    expect(isIgnored(repo, 'nested/secrets.txt')).toBe(true)
  })

  it('matches a *.ext glob pattern', () => {
    const repo = repoWithGitignore('*.log\n')
    expect(isIgnored(repo, 'debug.log')).toBe(true)
    expect(isIgnored(repo, 'nested/debug.log')).toBe(true)
    expect(isIgnored(repo, 'debug.log.txt')).toBe(false)
  })

  it('matches a directory-prefix pattern', () => {
    const repo = repoWithGitignore('build/\n')
    expect(isIgnored(repo, 'build/output.txt')).toBe(true)
    expect(isIgnored(repo, 'build/nested/output.txt')).toBe(true)
    expect(isIgnored(repo, 'notbuild/output.txt')).toBe(false)
  })

  it('supports multiple patterns, one per line', () => {
    const repo = repoWithGitignore('*.log\nbuild/\nsecrets.txt\n')
    expect(isIgnored(repo, 'debug.log')).toBe(true)
    expect(isIgnored(repo, 'build/x.txt')).toBe(true)
    expect(isIgnored(repo, 'secrets.txt')).toBe(true)
    expect(isIgnored(repo, 'menu.txt')).toBe(false)
  })

  it('skips blank lines when parsing patterns', () => {
    const repo = repoWithGitignore('*.log\n\n\nbuild/\n')
    expect(isIgnored(repo, 'debug.log')).toBe(true)
    expect(isIgnored(repo, 'build/x.txt')).toBe(true)
  })

  it('never ignores .gitignore itself, even if it would self-match', () => {
    const repo = repoWithGitignore('.gitignore\n')
    expect(isIgnored(repo, '.gitignore')).toBe(false)
  })

  it('matches a multi-segment exact-path pattern against that exact path', () => {
    const repo = repoWithGitignore('notes/draft.txt\n')
    expect(isIgnored(repo, 'notes/draft.txt')).toBe(true)
  })

  it('does not match a multi-segment exact-path pattern at deeper nesting', () => {
    const repo = repoWithGitignore('notes/draft.txt\n')
    expect(isIgnored(repo, 'a/notes/draft.txt')).toBe(false)
  })
})
