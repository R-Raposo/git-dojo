import { describe, expect, it } from 'vitest'
import { executeCommand } from './executeCommand'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'

describe('executeCommand — init', () => {
  it('initializes an empty repo on the default branch', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'init' })
    expect(result.repoState.branches).toEqual({})
    expect(result.repoState.head).toEqual({ type: 'branch', branchName: 'main' })
    expect(result.output).toEqual(['Initialized empty Git repository'])
  })

  it('initializes with a custom branch name', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'init', initialBranchName: 'trunk' })
    expect(result.repoState.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })
})

describe('executeCommand — add', () => {
  it('stages the given file from the working directory', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    const result = executeCommand(repo, { type: 'add', filePaths: ['a.txt'] })
    expect(result.repoState.stagingArea).toEqual({ 'a.txt': 'hello' })
    expect(result.output).toEqual([])
  })

  it('expands "." to every file in the working directory', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello', 'b.txt': 'world' },
    }
    const result = executeCommand(repo, { type: 'add', filePaths: ['.'] })
    expect(result.repoState.stagingArea).toEqual({ 'a.txt': 'hello', 'b.txt': 'world' })
  })
})

describe('executeCommand — commit', () => {
  it('commits staged changes and reports the branch and message', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
      stagingArea: { 'a.txt': 'hello' },
    }
    const result = executeCommand(repo, { type: 'commit', message: 'first commit' })
    expect(Object.keys(result.repoState.commits)).toHaveLength(1)
    expect(result.output).toEqual(['[main] first commit'])
  })

  it('reports nothing-to-commit as a no-op without throwing', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'commit', message: 'empty' })
    expect(result.repoState).toBe(repo)
    expect(result.output).toEqual(['nothing to commit, working tree clean'])
  })
})

describe('executeCommand — status', () => {
  it('reports a clean tree for an empty repo', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'status' })
    expect(result.repoState).toBe(repo)
    expect(result.output).toEqual(['nothing to commit, working tree clean'])
  })

  it('reports per-file status lines', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    const result = executeCommand(repo, { type: 'status' })
    expect(result.output).toEqual(['untracked: a.txt'])
  })

  it('reports a clean tree when everything is committed and unchanged', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
      stagingArea: { 'a.txt': 'hello' },
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'hello' } },
      },
      branches: { main: 'c1' },
      head: { type: 'branch', branchName: 'main' },
    }
    const result = executeCommand(repo, { type: 'status' })
    expect(result.output).toEqual(['nothing to commit, working tree clean'])
  })
})

describe('executeCommand — log', () => {
  it('reports "no commits yet" for an empty repo', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'log' })
    expect(result.output).toEqual(['no commits yet'])
  })

  it('reports one two-line entry per commit', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
    }
    const result = executeCommand(repo, { type: 'log' })
    expect(result.output).toEqual(['commit c1', '    first'])
  })
})

describe('executeCommand — diff', () => {
  it('reports "no changes" when staging matches the working directory', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'diff' })
    expect(result.output).toEqual(['no changes'])
  })

  it('reports modified and removed files', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'changed' },
      stagingArea: { 'a.txt': 'original', 'b.txt': 'gone' },
    }
    const result = executeCommand(repo, { type: 'diff' })
    expect(result.output).toEqual(['modified: a.txt', 'removed: b.txt'])
  })
})

describe('executeCommand: restore', () => {
  function repoWithStagedFiles(): RepoState {
    return {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'a', 'b.txt': 'b' },
      stagingArea: { 'a.txt': 'a', 'b.txt': 'b' },
    }
  }

  it('unstages the named file and produces no output', () => {
    const result = executeCommand(repoWithStagedFiles(), {
      type: 'restore',
      filePaths: ['a.txt'],
    })
    expect(result.repoState.stagingArea).toEqual({ 'b.txt': 'b' })
    expect(result.output).toEqual([])
  })

  it('expands "." to every currently staged path', () => {
    const result = executeCommand(repoWithStagedFiles(), {
      type: 'restore',
      filePaths: ['.'],
    })
    expect(result.repoState.stagingArea).toEqual({})
  })
})
