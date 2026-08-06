import { describe, expect, it } from 'vitest'
import { parseCommand } from './parseCommand'

describe('parseCommand — valid input', () => {
  it('parses "git init" with no args', () => {
    expect(parseCommand('git init')).toEqual({
      ok: true,
      command: { type: 'init' },
    })
  })

  it('parses "git init -b <branch>"', () => {
    expect(parseCommand('git init -b trunk')).toEqual({
      ok: true,
      command: { type: 'init', initialBranchName: 'trunk' },
    })
  })

  it('parses "git add <file>"', () => {
    expect(parseCommand('git add a.txt')).toEqual({
      ok: true,
      command: { type: 'add', filePaths: ['a.txt'] },
    })
  })

  it('parses "git add" with multiple files', () => {
    expect(parseCommand('git add a.txt b.txt')).toEqual({
      ok: true,
      command: { type: 'add', filePaths: ['a.txt', 'b.txt'] },
    })
  })

  it('parses "git add ."', () => {
    expect(parseCommand('git add .')).toEqual({
      ok: true,
      command: { type: 'add', filePaths: ['.'] },
    })
  })

  it('parses "git commit -m "<message>""', () => {
    expect(parseCommand('git commit -m "first commit"')).toEqual({
      ok: true,
      command: { type: 'commit', message: 'first commit' },
    })
  })

  it('parses "git commit -m" with leading/trailing whitespace around real content', () => {
    expect(parseCommand('git commit -m "  valid message  "')).toEqual({
      ok: true,
      command: { type: 'commit', message: '  valid message  ' },
    })
  })

  it('parses "git commit --amend" with no message', () => {
    expect(parseCommand('git commit --amend')).toEqual({
      ok: true,
      command: { type: 'commit-amend' },
    })
  })

  it('parses "git commit --amend -m "<message>""', () => {
    expect(parseCommand('git commit --amend -m "new"')).toEqual({
      ok: true,
      command: { type: 'commit-amend', message: 'new' },
    })
  })

  it('parses "git commit -m "<message>" --amend" (flag order reversed)', () => {
    expect(parseCommand('git commit -m "new" --amend')).toEqual({
      ok: true,
      command: { type: 'commit-amend', message: 'new' },
    })
  })

  it('parses "git status" with no args', () => {
    expect(parseCommand('git status')).toEqual({
      ok: true,
      command: { type: 'status' },
    })
  })

  it('parses "git log" with no args', () => {
    expect(parseCommand('git log')).toEqual({ ok: true, command: { type: 'log' } })
  })

  it('parses "git diff" with no args', () => {
    expect(parseCommand('git diff')).toEqual({ ok: true, command: { type: 'diff' } })
  })
})

describe('parseCommand — invalid input', () => {
  it('rejects blank input', () => {
    const result = parseCommand('')
    expect(result.ok).toBe(false)
  })

  it('rejects input not starting with "git"', () => {
    const result = parseCommand('status')
    expect(result).toEqual({
      ok: false,
      error: 'Unknown command "status". Commands must start with "git".',
    })
  })

  it('rejects "git" with no subcommand', () => {
    const result = parseCommand('git')
    expect(result.ok).toBe(false)
  })

  it('rejects an unrecognized git subcommand', () => {
    const result = parseCommand('git rebase')
    expect(result).toEqual({
      ok: false,
      error: 'Unknown git command "rebase".',
    })
  })

  it('rejects a recognized subcommand outside the supplied allow-list', () => {
    const result = parseCommand('git diff', new Set(['init', 'add', 'commit', 'status']))
    expect(result).toEqual({
      ok: false,
      error: '"git diff" isn\'t unlocked yet.',
    })
  })

  it('rejects "git add" with no file arguments', () => {
    const result = parseCommand('git add')
    expect(result.ok).toBe(false)
  })

  it('rejects "git commit" with no -m flag', () => {
    const result = parseCommand('git commit')
    expect(result.ok).toBe(false)
  })

  it('rejects "git commit -m" with no message', () => {
    const result = parseCommand('git commit -m')
    expect(result.ok).toBe(false)
  })

  it('rejects "git commit -m" with a whitespace-only message', () => {
    const result = parseCommand('git commit -m "   "')
    expect(result).toEqual({
      ok: false,
      error: 'Commit message cannot be empty. Usage: git commit -m "<message>"',
    })
  })

  it('rejects "git commit --amend -m" with an empty message', () => {
    const result = parseCommand('git commit --amend -m ""')
    expect(result).toEqual({
      ok: false,
      error: 'Commit message cannot be empty. Usage: git commit --amend [-m "<message>"]',
    })
  })

  it('rejects "git status" with unexpected arguments', () => {
    const result = parseCommand('git status --foo')
    expect(result.ok).toBe(false)
  })

  it('rejects "git init" with an unrecognized flag', () => {
    const result = parseCommand('git init --bogus')
    expect(result.ok).toBe(false)
  })
})

describe('parseCommand: restore', () => {
  it('parses git restore --staged with a single file', () => {
    expect(parseCommand('git restore --staged menu.txt')).toEqual({
      ok: true,
      command: { type: 'restore', filePaths: ['menu.txt'] },
    })
  })

  it('parses git restore --staged with multiple files', () => {
    expect(parseCommand('git restore --staged a.txt b.txt')).toEqual({
      ok: true,
      command: { type: 'restore', filePaths: ['a.txt', 'b.txt'] },
    })
  })

  it('parses git restore --staged .', () => {
    expect(parseCommand('git restore --staged .')).toEqual({
      ok: true,
      command: { type: 'restore', filePaths: ['.'] },
    })
  })

  it('rejects the plain working-tree form and explains why', () => {
    const result = parseCommand('git restore menu.txt')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain('discards your uncommitted file changes')
      expect(result.error).toContain('git restore --staged <file>')
    }
  })

  it('rejects bare git restore with a usage error', () => {
    expect(parseCommand('git restore')).toEqual({
      ok: false,
      error: 'Usage: git restore --staged <file>...',
    })
  })

  it('rejects git restore --staged without files with a usage error', () => {
    expect(parseCommand('git restore --staged')).toEqual({
      ok: false,
      error: 'Usage: git restore --staged <file>...',
    })
  })
})

describe('parseCommand: branch/checkout/switch/merge', () => {
  it('parses git branch (list) and git branch <name> (create)', () => {
    expect(parseCommand('git branch')).toEqual({
      ok: true,
      command: { type: 'branch' },
    })
    expect(parseCommand('git branch feature')).toEqual({
      ok: true,
      command: { type: 'branch', branchName: 'feature' },
    })
  })

  it('parses git checkout <target> and git checkout -b <name>', () => {
    expect(parseCommand('git checkout feature')).toEqual({
      ok: true,
      command: { type: 'checkout', target: 'feature', createBranch: false },
    })
    expect(parseCommand('git checkout -b feature')).toEqual({
      ok: true,
      command: { type: 'checkout', target: 'feature', createBranch: true },
    })
  })

  it('parses git checkout --ours/--theirs <file>...', () => {
    expect(parseCommand('git checkout --ours a.txt')).toEqual({
      ok: true,
      command: { type: 'checkout-side', side: 'ours', filePaths: ['a.txt'] },
    })
    expect(parseCommand('git checkout --theirs a.txt b.txt')).toEqual({
      ok: true,
      command: { type: 'checkout-side', side: 'theirs', filePaths: ['a.txt', 'b.txt'] },
    })
  })

  it('parses git switch as a checkout alias', () => {
    expect(parseCommand('git switch feature')).toEqual({
      ok: true,
      command: { type: 'checkout', target: 'feature', createBranch: false },
    })
    expect(parseCommand('git switch -c feature')).toEqual({
      ok: true,
      command: { type: 'checkout', target: 'feature', createBranch: true },
    })
  })

  it('parses git merge <branch> and git merge --abort', () => {
    expect(parseCommand('git merge feature')).toEqual({
      ok: true,
      command: { type: 'merge', branchName: 'feature' },
    })
    expect(parseCommand('git merge --abort')).toEqual({
      ok: true,
      command: { type: 'merge-abort' },
    })
  })

  it('rejects malformed forms with usage errors', () => {
    expect(parseCommand('git branch a b').ok).toBe(false)
    expect(parseCommand('git checkout').ok).toBe(false)
    expect(parseCommand('git checkout --ours').ok).toBe(false)
    expect(parseCommand('git switch').ok).toBe(false)
    expect(parseCommand('git switch --ours a.txt').ok).toBe(false)
    expect(parseCommand('git merge').ok).toBe(false)
  })
})

describe('parseCommand: remote commands', () => {
  it('parses remote list/add, clone, fetch, push, pull', () => {
    expect(parseCommand('git remote')).toEqual({ ok: true, command: { type: 'remote' } })
    expect(parseCommand('git remote add origin https://example.test/cafe.git')).toEqual({
      ok: true,
      command: { type: 'remote', addName: 'origin' },
    })
    expect(parseCommand('git clone')).toEqual({ ok: true, command: { type: 'clone' } })
    expect(parseCommand('git clone https://example.test/cafe.git')).toEqual({
      ok: true,
      command: { type: 'clone' },
    })
    expect(parseCommand('git fetch')).toEqual({ ok: true, command: { type: 'fetch' } })
    expect(parseCommand('git fetch origin')).toEqual({ ok: true, command: { type: 'fetch' } })
    expect(parseCommand('git push')).toEqual({ ok: true, command: { type: 'push' } })
    expect(parseCommand('git push origin')).toEqual({ ok: true, command: { type: 'push' } })
    expect(parseCommand('git push origin main')).toEqual({
      ok: true,
      command: { type: 'push', branchName: 'main' },
    })
    expect(parseCommand('git pull')).toEqual({ ok: true, command: { type: 'pull' } })
    expect(parseCommand('git pull origin')).toEqual({ ok: true, command: { type: 'pull' } })
  })

  it('rejects malformed remote commands', () => {
    expect(parseCommand('git remote add').ok).toBe(false)
    expect(parseCommand('git clone a b').ok).toBe(false)
    expect(parseCommand('git fetch upstream').ok).toBe(false)
    expect(parseCommand('git push upstream main').ok).toBe(false)
    expect(parseCommand('git pull upstream').ok).toBe(false)
  })
})

describe('parseCommand: tag', () => {
  it('parses git tag (list) and git tag <name> (create)', () => {
    expect(parseCommand('git tag')).toEqual({ ok: true, command: { type: 'tag' } })
    expect(parseCommand('git tag v1')).toEqual({
      ok: true,
      command: { type: 'tag', tagName: 'v1' },
    })
  })

  it('rejects malformed forms with a usage error', () => {
    expect(parseCommand('git tag a b').ok).toBe(false)
    expect(parseCommand('git tag -f v1').ok).toBe(false)
  })
})

describe('parseCommand: reset', () => {
  it('parses git reset --soft <target>', () => {
    const result = parseCommand('git reset --soft HEAD~1')
    expect(result).toEqual({ ok: true, command: { type: 'reset', target: 'HEAD~1', mode: 'soft' } })
  })

  it('parses git reset --mixed <target>', () => {
    const result = parseCommand('git reset --mixed HEAD~1')
    expect(result).toEqual({ ok: true, command: { type: 'reset', target: 'HEAD~1', mode: 'mixed' } })
  })

  it('parses git reset --hard <target>', () => {
    const result = parseCommand('git reset --hard HEAD~1')
    expect(result).toEqual({ ok: true, command: { type: 'reset', target: 'HEAD~1', mode: 'hard' } })
  })

  it('defaults bare git reset <target> to mixed', () => {
    const result = parseCommand('git reset HEAD~1')
    expect(result).toEqual({ ok: true, command: { type: 'reset', target: 'HEAD~1', mode: 'mixed' } })
  })

  it('rejects bare git reset with no target as a usage error', () => {
    const result = parseCommand('git reset')
    expect(result).toEqual({
      ok: false,
      error: 'Usage: git reset [--soft|--mixed|--hard] <target>',
    })
  })

  it('rejects an unknown flag', () => {
    const result = parseCommand('git reset --bogus HEAD~1')
    expect(result).toEqual({
      ok: false,
      error: 'Usage: git reset [--soft|--mixed|--hard] <target>',
    })
  })
})

describe('parseCommand — git branch -d/-D/-m', () => {
  it('parses "git branch -d <name>" as a branch-delete command', () => {
    const result = parseCommand('git branch -d feature')
    expect(result).toEqual({
      ok: true,
      command: { type: 'branch-delete', branchName: 'feature' },
    })
  })

  it('parses "git branch -D <name>" as the same branch-delete command', () => {
    const result = parseCommand('git branch -D feature')
    expect(result).toEqual({
      ok: true,
      command: { type: 'branch-delete', branchName: 'feature' },
    })
  })

  it('parses "git branch -m <old> <new>" as a branch-rename command', () => {
    const result = parseCommand('git branch -m feature feature-renamed')
    expect(result).toEqual({
      ok: true,
      command: { type: 'branch-rename', oldName: 'feature', newName: 'feature-renamed' },
    })
  })

  it('rejects "git branch -d" with no branch name', () => {
    const result = parseCommand('git branch -d')
    expect(result.ok).toBe(false)
  })

  it('rejects "git branch -m" with only one name', () => {
    const result = parseCommand('git branch -m feature')
    expect(result.ok).toBe(false)
  })

  it('rejects "git branch -d" with more than one branch name', () => {
    const result = parseCommand('git branch -d one two')
    expect(result.ok).toBe(false)
  })
})

describe('parseCommand: git push --delete', () => {
  it('parses "git push origin --delete <branch>" as push-delete', () => {
    const result = parseCommand('git push origin --delete feature-x')
    expect(result).toEqual({ ok: true, command: { type: 'push-delete', branchName: 'feature-x' } })
  })

  it('parses "git push --delete <branch>" (origin implied) as push-delete', () => {
    const result = parseCommand('git push --delete feature-x')
    expect(result).toEqual({ ok: true, command: { type: 'push-delete', branchName: 'feature-x' } })
  })

  it('rejects --delete with no branch name', () => {
    const result = parseCommand('git push origin --delete')
    expect(result.ok).toBe(false)
  })

  it('still parses a normal "git push origin <branch>" as push', () => {
    const result = parseCommand('git push origin main')
    expect(result).toEqual({
      ok: true,
      command: { type: 'push', branchName: 'main' },
    })
  })
})

describe('parseCommand: git revert', () => {
  it('parses "git revert <commit-id>"', () => {
    const result = parseCommand('git revert c3')
    expect(result).toEqual({ ok: true, command: { type: 'revert', target: 'c3' } })
  })

  it('parses "git revert <branch-name>"', () => {
    const result = parseCommand('git revert main')
    expect(result).toEqual({ ok: true, command: { type: 'revert', target: 'main' } })
  })

  it('parses "git revert HEAD~n"', () => {
    const result = parseCommand('git revert HEAD~1')
    expect(result).toEqual({ ok: true, command: { type: 'revert', target: 'HEAD~1' } })
  })

  it('rejects bare "git revert" with no target', () => {
    const result = parseCommand('git revert')
    expect(result).toEqual({ ok: false, error: 'Usage: git revert <target>' })
  })
})

describe('git cherry-pick', () => {
  it('parses a target', () => {
    expect(parseCommand('git cherry-pick abc123')).toEqual({
      ok: true,
      command: { type: 'cherry-pick', target: 'abc123' },
    })
  })

  it('rejects missing target', () => {
    const result = parseCommand('git cherry-pick')
    expect(result.ok).toBe(false)
  })

  it('rejects a flag-looking target', () => {
    const result = parseCommand('git cherry-pick --continue')
    expect(result.ok).toBe(false)
  })

  it('rejects extra arguments', () => {
    const result = parseCommand('git cherry-pick abc123 def456')
    expect(result.ok).toBe(false)
  })
})
