import { describe, expect, it } from 'vitest'
import { tokenize } from './tokenize'

describe('tokenize', () => {
  it('splits plain whitespace-separated words', () => {
    expect(tokenize('git status')).toEqual(['git', 'status'])
  })

  it('collapses repeated whitespace', () => {
    expect(tokenize('git   add   a.txt')).toEqual(['git', 'add', 'a.txt'])
  })

  it('treats a double-quoted span as one token, stripping the quotes', () => {
    expect(tokenize('git commit -m "first commit"')).toEqual([
      'git',
      'commit',
      '-m',
      'first commit',
    ])
  })

  it('treats a single-quoted span as one token, stripping the quotes', () => {
    expect(tokenize("git commit -m 'first commit'")).toEqual([
      'git',
      'commit',
      '-m',
      'first commit',
    ])
  })

  it('returns an empty array for blank input', () => {
    expect(tokenize('')).toEqual([])
    expect(tokenize('   ')).toEqual([])
  })
})
