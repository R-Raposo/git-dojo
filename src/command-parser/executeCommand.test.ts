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

describe('executeCommand: branch/checkout/merge', () => {
  function branchedRepo(): RepoState {
    return {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'base', timestamp: 1, tree: { 'a.txt': 'base\n' } },
        c2: { id: 'c2', parents: ['c1'], message: 'ours', timestamp: 2, tree: { 'a.txt': 'ours\n' } },
        c3: { id: 'c3', parents: ['c1'], message: 'theirs', timestamp: 3, tree: { 'a.txt': 'theirs\n' } },
      },
      branches: { main: 'c2', other: 'c3' },
      stagingArea: { 'a.txt': 'ours\n' },
      workingDirectory: { 'a.txt': 'ours\n' },
    }
  }

  it('lists branches with the current one starred', () => {
    const result = executeCommand(branchedRepo(), { type: 'branch' })
    expect(result.output).toEqual(['* main', '  other'])
  })

  it('creates a branch silently and reports duplicates', () => {
    const created = executeCommand(branchedRepo(), { type: 'branch', branchName: 'wip' })
    expect(created.repoState.branches['wip']).toBe('c2')
    expect(created.output).toEqual([])
    const dup = executeCommand(branchedRepo(), { type: 'branch', branchName: 'main' })
    expect(dup.output).toEqual(["a branch named 'main' already exists"])
  })

  it('reports switches, new branches, and detached HEAD distinctly', () => {
    const sw = executeCommand(branchedRepo(), { type: 'checkout', target: 'other', createBranch: false })
    expect(sw.output).toEqual(["Switched to branch 'other'"])
    const nb = executeCommand(branchedRepo(), { type: 'checkout', target: 'wip', createBranch: true })
    expect(nb.output).toEqual(["Switched to a new branch 'wip'"])
    const det = executeCommand(branchedRepo(), { type: 'checkout', target: 'c1', createBranch: false })
    expect(det.output).toEqual(['HEAD is now at c1'])
  })

  it('blocks a dirty checkout with an explanation', () => {
    const dirty: RepoState = {
      ...branchedRepo(),
      workingDirectory: { 'a.txt': 'edited\n' },
    }
    const result = executeCommand(dirty, { type: 'checkout', target: 'other', createBranch: false })
    expect(result.repoState).toBe(dirty)
    expect(result.output[0]).toContain('your local changes would be overwritten')
  })

  it('reports a conflicted merge and blocks commit until resolved', () => {
    const conflicted = executeCommand(branchedRepo(), { type: 'merge', branchName: 'other' })
    expect(conflicted.output[0]).toContain('CONFLICT')
    expect(conflicted.repoState.mergeConflict).toBeDefined()
    const tooEarly = executeCommand(conflicted.repoState, { type: 'commit', message: 'nope' })
    expect(tooEarly.output[0]).toContain('unresolved conflicts')
  })

  it('resolves via checkout-side + add + commit', () => {
    let state = executeCommand(branchedRepo(), { type: 'merge', branchName: 'other' }).repoState
    state = executeCommand(state, { type: 'checkout-side', side: 'theirs', filePaths: ['a.txt'] }).repoState
    state = executeCommand(state, { type: 'add', filePaths: ['a.txt'] }).repoState
    const done = executeCommand(state, { type: 'commit', message: 'Merge other' })
    expect(done.repoState.mergeConflict).toBeUndefined()
    expect(done.repoState.commits[done.repoState.branches['main']].parents).toEqual(['c2', 'c3'])
  })

  it('aborts a merge and reports when there is nothing to abort', () => {
    const conflicted = executeCommand(branchedRepo(), { type: 'merge', branchName: 'other' }).repoState
    const aborted = executeCommand(conflicted, { type: 'merge-abort' })
    expect(aborted.output).toEqual(['Merge aborted'])
    expect(aborted.repoState.mergeConflict).toBeUndefined()
    const nothing = executeCommand(branchedRepo(), { type: 'merge-abort' })
    expect(nothing.output).toEqual(['error: no merge to abort'])
  })

  it('reports already up to date', () => {
    const repo = branchedRepo()
    const onOther: RepoState = {
      ...repo,
      commits: {
        ...repo.commits,
        c4: { id: 'c4', parents: ['c3'], message: 'more', timestamp: 4, tree: { 'a.txt': 'more\n' } },
      },
      branches: { main: 'c1', other: 'c4' },
      head: { type: 'branch', branchName: 'other' },
      stagingArea: { 'a.txt': 'more\n' },
      workingDirectory: { 'a.txt': 'more\n' },
    }
    const result = executeCommand(onOther, { type: 'merge', branchName: 'main' })
    expect(result.output).toEqual(['Already up to date'])
  })
})
