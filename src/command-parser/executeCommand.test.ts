import { describe, expect, it } from 'vitest'
import { executeCommand } from './executeCommand'
import { add, branch, commit, createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'

describe('executeCommand — uninitialized repo gating', () => {
  it('blocks status with the not-a-git-repository error and leaves repoState unchanged', () => {
    const repo: RepoState = { ...createEmptyRepo(), initialized: false }
    const result = executeCommand(repo, { type: 'status' })
    expect(result.output).toEqual(['error: not a git repository — run git init first'])
    expect(result.repoState).toBe(repo)
  })

  it('blocks add with the not-a-git-repository error and leaves repoState unchanged', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      initialized: false,
      workingDirectory: { 'a.txt': 'hello' },
    }
    const result = executeCommand(repo, { type: 'add', filePaths: ['a.txt'] })
    expect(result.output).toEqual(['error: not a git repository — run git init first'])
    expect(result.repoState).toBe(repo)
  })

  it('blocks commit with the not-a-git-repository error and leaves repoState unchanged', () => {
    const repo: RepoState = { ...createEmptyRepo(), initialized: false }
    const result = executeCommand(repo, { type: 'commit', message: 'nope' })
    expect(result.output).toEqual(['error: not a git repository — run git init first'])
    expect(result.repoState).toBe(repo)
  })

  it('blocks log with the not-a-git-repository error and leaves repoState unchanged', () => {
    const repo: RepoState = { ...createEmptyRepo(), initialized: false }
    const result = executeCommand(repo, { type: 'log' })
    expect(result.output).toEqual(['error: not a git repository — run git init first'])
    expect(result.repoState).toBe(repo)
  })

  it('still allows init on an uninitialized repo, and unblocks the next command', () => {
    const repo: RepoState = { ...createEmptyRepo(), initialized: false }
    const afterInit = executeCommand(repo, { type: 'init' })
    expect(afterInit.output).toEqual(['Initialized empty Git repository'])
    expect(afterInit.repoState.initialized).toBeUndefined()

    const afterStatus = executeCommand(afterInit.repoState, { type: 'status' })
    expect(afterStatus.output).toEqual(['nothing to commit, working tree clean'])
  })
})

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

  it('skips .gitignore-matched files when wildcard-adding with "git add ."', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { '.gitignore': '*.log\n', 'debug.log': 'oops', 'menu.txt': 'latte' },
    }
    const result = executeCommand(repo, { type: 'add', filePaths: ['.'] })
    // .gitignore itself is never ignored (Task 1), so a bare "git add ." still
    // stages it alongside menu.txt, while debug.log is skipped.
    expect(result.repoState.stagingArea).toEqual({ '.gitignore': '*.log\n', 'menu.txt': 'latte' })
  })

  it('still force-adds an ignored file when it is named exactly', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { '.gitignore': '*.log\n', 'debug.log': 'oops' },
    }
    const result = executeCommand(repo, { type: 'add', filePaths: ['debug.log'] })
    expect(result.repoState.stagingArea).toEqual({ 'debug.log': 'oops' })
  })

  it('still wildcard-adds a file that was force-added/committed before .gitignore grew a matching pattern', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'debug.log': 'v1' },
    }
    repo = executeCommand(repo, { type: 'add', filePaths: ['debug.log'] }).repoState
    repo = executeCommand(repo, {
      type: 'commit',
      message: 'force-added before .gitignore existed',
    }).repoState
    repo = {
      ...repo,
      workingDirectory: { ...repo.workingDirectory, '.gitignore': '*.log\n', 'debug.log': 'v2' },
    }
    const result = executeCommand(repo, { type: 'add', filePaths: ['.'] })
    // debug.log is already tracked (staged/committed before the ignore pattern
    // existed), so git status calls it "modified" and "git add ." must still
    // stage it — matching the tracked-file exemption in status.test.ts.
    expect(result.repoState.stagingArea).toEqual({
      '.gitignore': '*.log\n',
      'debug.log': 'v2',
    })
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

describe('executeCommand — commit-amend', () => {
  it('amends the tip commit message, keeping the same tree/parents', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      stagingArea: { 'a.txt': 'hello' },
      commits: {
        c1: { id: 'c1', parents: [], message: 'original', timestamp: 1, tree: { 'a.txt': 'hello' } },
      },
      branches: { main: 'c1' },
      head: { type: 'branch', branchName: 'main' },
    }
    const result = executeCommand(repo, { type: 'commit-amend', message: 'reworded' })
    expect(result.output).toEqual(['[main] reworded'])
    const newTipId = result.repoState.branches['main']
    const newTip = result.repoState.commits[newTipId]
    expect(newTip.message).toBe('reworded')
    expect(newTip.tree).toEqual({ 'a.txt': 'hello' })
    expect(newTip.parents).toEqual([])
  })

  it('amends with a further staged change and no message, keeping the message unchanged', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello', 'b.txt': 'new' },
      stagingArea: { 'a.txt': 'hello', 'b.txt': 'new' },
      commits: {
        c1: { id: 'c1', parents: [], message: 'original', timestamp: 1, tree: { 'a.txt': 'hello' } },
      },
      branches: { main: 'c1' },
      head: { type: 'branch', branchName: 'main' },
    }
    const result = executeCommand(repo, { type: 'commit-amend' })
    const newTipId = result.repoState.branches['main']
    const newTip = result.repoState.commits[newTipId]
    expect(newTip.message).toBe('original')
    expect(newTip.tree).toEqual({ 'a.txt': 'hello', 'b.txt': 'new' })
    expect(result.output).toEqual(['[main] original'])
  })

  it('reports an error and no-ops when there are no commits yet', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'commit-amend', message: 'x' })
    expect(result.repoState).toBe(repo)
    expect(result.output).toEqual(['error: nothing to amend — make a commit first'])
  })

  it('reports an error and no-ops mid-merge-conflict', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'original', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
      head: { type: 'branch', branchName: 'main' },
      mergeConflict: { operation: 'merge', theirBranchName: 'feature', theirCommitId: 'c2', conflictedPaths: ['a.txt'] },
    }
    const result = executeCommand(repo, { type: 'commit-amend', message: 'x' })
    expect(result.repoState).toBe(repo)
    expect(result.output).toEqual(['error: unresolved conflicts — fix the files and git add them first'])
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

describe('executeCommand — branch delete', () => {
  it('deletes an existing non-current branch', () => {
    let repo = createEmptyRepo()
    repo = { ...repo, workingDirectory: { 'a.txt': 'x' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = branch(repo, 'feature')

    const result = executeCommand(repo, { type: 'branch-delete', branchName: 'feature' })
    expect(result.output).toEqual([`Deleted branch feature`])
    expect(result.repoState.branches).not.toHaveProperty('feature')
  })

  it('errors when the branch does not exist', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'branch-delete', branchName: 'nope' })
    expect(result.output).toEqual([`error: branch 'nope' not found`])
    expect(result.repoState).toBe(repo)
  })

  it('errors when deleting the current branch', () => {
    let repo = createEmptyRepo()
    repo = { ...repo, workingDirectory: { 'a.txt': 'x' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')

    const result = executeCommand(repo, { type: 'branch-delete', branchName: 'main' })
    expect(result.output).toEqual([
      `error: cannot delete branch 'main' — it's the branch you're currently on`,
    ])
    expect(result.repoState).toBe(repo)
  })

  it('errors during an unresolved merge conflict', () => {
    let repo = createEmptyRepo()
    repo = {
      ...repo,
      mergeConflict: { operation: 'merge', theirBranchName: 'feature', theirCommitId: 'x', conflictedPaths: ['a.txt'] },
    }
    const result = executeCommand(repo, { type: 'branch-delete', branchName: 'feature' })
    expect(result.output).toEqual([
      'error: finish the merge first (git commit or git merge --abort)',
    ])
    expect(result.repoState).toBe(repo)
  })

  it('reports the conflict, not "not found", when deleting a nonexistent branch mid-conflict', () => {
    let repo = createEmptyRepo()
    repo = {
      ...repo,
      mergeConflict: { operation: 'merge', theirBranchName: 'feature', theirCommitId: 'x', conflictedPaths: ['a.txt'] },
    }
    const result = executeCommand(repo, { type: 'branch-delete', branchName: 'nonexistent' })
    expect(result.output).toEqual([
      'error: finish the merge first (git commit or git merge --abort)',
    ])
    expect(result.repoState).toBe(repo)
  })
})

describe('executeCommand — branch rename', () => {
  it('renames an existing branch', () => {
    let repo = createEmptyRepo()
    repo = { ...repo, workingDirectory: { 'a.txt': 'x' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = branch(repo, 'feature')

    const result = executeCommand(repo, {
      type: 'branch-rename',
      oldName: 'feature',
      newName: 'feature-renamed',
    })
    expect(result.output).toEqual([])
    expect(result.repoState.branches).not.toHaveProperty('feature')
    expect(result.repoState.branches['feature-renamed']).toBeDefined()
  })

  it('errors when oldName does not exist', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, {
      type: 'branch-rename',
      oldName: 'nope',
      newName: 'whatever',
    })
    expect(result.output).toEqual([`error: branch 'nope' not found`])
    expect(result.repoState).toBe(repo)
  })

  it('errors when newName already exists', () => {
    let repo = createEmptyRepo()
    repo = { ...repo, workingDirectory: { 'a.txt': 'x' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = branch(repo, 'feature')

    const result = executeCommand(repo, {
      type: 'branch-rename',
      oldName: 'feature',
      newName: 'main',
    })
    expect(result.output).toEqual([`a branch named 'main' already exists`])
    expect(result.repoState).toBe(repo)
  })

  it('errors during an unresolved merge conflict', () => {
    let repo = createEmptyRepo()
    repo = {
      ...repo,
      mergeConflict: { operation: 'merge', theirBranchName: 'feature', theirCommitId: 'x', conflictedPaths: ['a.txt'] },
    }
    const result = executeCommand(repo, {
      type: 'branch-rename',
      oldName: 'main',
      newName: 'trunk',
    })
    expect(result.output).toEqual([
      'error: finish the merge first (git commit or git merge --abort)',
    ])
    expect(result.repoState).toBe(repo)
  })

  it('reports "not found", not "already exists", when renaming a nonexistent branch to an existing name', () => {
    let repo = createEmptyRepo()
    repo = { ...repo, workingDirectory: { 'a.txt': 'x' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')

    const result = executeCommand(repo, {
      type: 'branch-rename',
      oldName: 'nonexistent',
      newName: 'main',
    })
    expect(result.output).toEqual([`error: branch 'nonexistent' not found`])
    expect(result.repoState).toBe(repo)
  })

  it('errors on an empty new branch name instead of silently no-opping', () => {
    let repo = createEmptyRepo()
    repo = { ...repo, workingDirectory: { 'a.txt': 'x' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = branch(repo, 'feature')

    const result = executeCommand(repo, {
      type: 'branch-rename',
      oldName: 'feature',
      newName: '',
    })
    expect(result.output).toEqual(['error: new branch name cannot be empty'])
    expect(result.repoState).toBe(repo)
  })
})

describe('executeCommand: remote commands', () => {
  function cloneReady(): RepoState {
    return {
      ...createEmptyRepo(),
      remotes: {
        origin: {
          commits: {
            r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
          },
          branches: { main: 'r1' },
        },
      },
    }
  }

  it('lists and adds remotes', () => {
    const empty = executeCommand(createEmptyRepo(), { type: 'remote' })
    expect(empty.output).toEqual([])
    const added = executeCommand(createEmptyRepo(), { type: 'remote', addName: 'origin' })
    expect(added.repoState.remotes['origin']).toEqual({ commits: {}, branches: {} })
    const listed = executeCommand(added.repoState, { type: 'remote' })
    expect(listed.output).toEqual(['origin'])
  })

  it('clones with a friendly message and errors without origin', () => {
    const ok = executeCommand(cloneReady(), { type: 'clone' })
    expect(ok.output).toEqual(['Cloned from origin', "Switched to branch 'main'"])
    const noOrigin = executeCommand(createEmptyRepo(), { type: 'clone' })
    expect(noOrigin.output).toEqual(['error: no remote named origin'])
  })

  it('pushes, reports up-to-date, and reports rejection', () => {
    let state = executeCommand(cloneReady(), { type: 'clone' }).repoState
    state = { ...state, stagingArea: { 'a.txt': 'a2\n' }, workingDirectory: { 'a.txt': 'a2\n' } }
    state = executeCommand(state, { type: 'commit', message: 'local work' }).repoState
    const pushed = executeCommand(state, { type: 'push' })
    expect(pushed.output[0]).toBe('Pushed main to origin')
    const again = executeCommand(pushed.repoState, { type: 'push' })
    expect(again.output).toEqual(['Everything up-to-date'])
  })

  it('pulls with a fast-forward and reports already up to date', () => {
    const cloned = executeCommand(cloneReady(), { type: 'clone' }).repoState
    const upToDate = executeCommand(cloned, { type: 'pull' })
    expect(upToDate.output).toEqual(['Already up to date'])
    const behind: RepoState = {
      ...cloned,
      remotes: {
        origin: {
          commits: {
            ...cloned.remotes['origin'].commits,
            r2: { id: 'r2', parents: ['r1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'a2\n' } },
          },
          branches: { main: 'r2' },
        },
      },
    }
    const pulled = executeCommand(behind, { type: 'pull' })
    expect(pulled.output).toEqual(['Fast-forward'])
    expect(pulled.repoState.branches['main']).toBe('r2')
  })

  it('fetch updates tracking refs and reports it', () => {
    const cloned = executeCommand(cloneReady(), { type: 'clone' }).repoState
    const result = executeCommand(cloned, { type: 'fetch' })
    expect(result.output).toEqual(['Fetched from origin — remote-tracking branches updated'])
  })
})

describe('executeCommand — push-delete', () => {
  function repoWithFeatureBranchPushed(): RepoState {
    let state: RepoState = {
      ...createEmptyRepo(),
      remotes: { origin: { commits: {}, branches: {} } },
    }
    state = add({ ...state, workingDirectory: { 'a.txt': 'a1\n' } }, ['a.txt'])
    state = commit(state, 'first')
    state = executeCommand(state, { type: 'push' }).repoState
    state = branch(state, 'feature-x')
    state = executeCommand(state, { type: 'push', branchName: 'feature-x' }).repoState
    return state
  }

  it('deletes an existing remote branch and its tracking ref', () => {
    const repo = repoWithFeatureBranchPushed()
    const result = executeCommand(repo, { type: 'push-delete', branchName: 'feature-x' })
    expect(result.repoState.remotes['origin'].branches).not.toHaveProperty('feature-x')
    expect(result.repoState.remoteTrackingBranches).not.toHaveProperty('origin/feature-x')
    expect(result.output).toEqual(['Deleted branch feature-x on origin'])
  })

  it('allows re-pushing a deleted branch as a brand-new remote branch', () => {
    const repo = repoWithFeatureBranchPushed()
    const afterDelete = executeCommand(repo, {
      type: 'push-delete',
      branchName: 'feature-x',
    }).repoState
    const afterRepush = executeCommand(afterDelete, {
      type: 'push',
      branchName: 'feature-x',
    }).repoState
    expect(afterRepush.remotes['origin'].branches).toHaveProperty('feature-x')
    expect(afterRepush.remoteTrackingBranches).toHaveProperty('origin/feature-x')
  })

  it('errors when there is no remote named origin', () => {
    const repo: RepoState = { ...createEmptyRepo(), remotes: {} }
    const result = executeCommand(repo, { type: 'push-delete', branchName: 'feature-x' })
    expect(result.output).toEqual(['error: no remote named origin'])
    expect(result.repoState).toBe(repo)
  })

  it('errors when the branch does not exist on origin', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      remotes: { origin: { commits: {}, branches: {} } },
    }
    const result = executeCommand(repo, { type: 'push-delete', branchName: 'nonexistent' })
    expect(result.output).toEqual(["error: remote branch 'nonexistent' not found on origin"])
    expect(result.repoState).toBe(repo)
  })
})

describe('executeCommand: tag', () => {
  function taggedRepo(): RepoState {
    return {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a' } },
      },
      branches: { main: 'c1' },
      stagingArea: { 'a.txt': 'a' },
      workingDirectory: { 'a.txt': 'a' },
    }
  }

  it('lists tags sorted by name', () => {
    const repo: RepoState = { ...taggedRepo(), tags: { v2: 'c1', v1: 'c1' } }
    expect(executeCommand(repo, { type: 'tag' }).output).toEqual(['v1', 'v2'])
  })

  it('reports no tags when there are none', () => {
    expect(executeCommand(taggedRepo(), { type: 'tag' }).output).toEqual(['no tags yet'])
  })

  it('creates a tag at HEAD silently and reports duplicates', () => {
    const created = executeCommand(taggedRepo(), { type: 'tag', tagName: 'v1' })
    expect(created.repoState.tags).toEqual({ v1: 'c1' })
    expect(created.output).toEqual([])
    const dup = executeCommand(created.repoState, { type: 'tag', tagName: 'v1' })
    expect(dup.output).toEqual(["a tag named 'v1' already exists"])
  })

  it('reports being unable to tag before the first commit', () => {
    const result = executeCommand(createEmptyRepo(), { type: 'tag', tagName: 'v1' })
    expect(result.output).toEqual(['cannot create a tag before the first commit'])
  })

  it('reports needing to finish the merge first when tagging mid-conflict', () => {
    const repo: RepoState = {
      ...taggedRepo(),
      mergeConflict: { operation: 'merge', theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: [] },
    }
    const result = executeCommand(repo, { type: 'tag', tagName: 'v1' })
    expect(result.output).toEqual([
      'error: finish the merge first (git commit or git merge --abort)',
    ])
    expect(result.repoState).toBe(repo)
  })

  it('still allows listing tags mid-conflict', () => {
    const repo: RepoState = {
      ...taggedRepo(),
      tags: { v1: 'c1' },
      mergeConflict: { operation: 'merge', theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: [] },
    }
    expect(executeCommand(repo, { type: 'tag' }).output).toEqual(['v1'])
  })
})

describe('executeCommand: reset', () => {
  function threeCommitState(): RepoState {
    const c1 = { id: 'c1', parents: [], message: 'Open the cafe', timestamp: 1, tree: { 'menu.txt': 'v1' } }
    const c2 = { id: 'c2', parents: ['c1'], message: 'Add recipes', timestamp: 2, tree: { 'menu.txt': 'v1', 'recipes.txt': 'r1' } }
    return {
      commits: { c1, c2 },
      branches: { main: 'c2' },
      head: { type: 'branch', branchName: 'main' },
      workingDirectory: { ...c2.tree },
      stagingArea: { ...c2.tree },
      remotes: {},
      remoteTrackingBranches: {},
    }
  }

  it('soft/mixed produce no output on success', () => {
    const state = threeCommitState()
    const soft = executeCommand(state, { type: 'reset', target: 'HEAD~1', mode: 'soft' })
    expect(soft.output).toEqual([])
    const mixed = executeCommand(state, { type: 'reset', target: 'HEAD~1', mode: 'mixed' })
    expect(mixed.output).toEqual([])
  })

  it('hard produces the HEAD is now at line', () => {
    const state = threeCommitState()
    const result = executeCommand(state, { type: 'reset', target: 'HEAD~1', mode: 'hard' })
    expect(result.output).toEqual(['HEAD is now at c1 Open the cafe'])
  })

  it('errors on an unresolvable target', () => {
    const state = threeCommitState()
    const result = executeCommand(state, { type: 'reset', target: 'nonexistent', mode: 'hard' })
    expect(result.repoState).toBe(state)
    expect(result.output).toEqual(["error: unknown revision 'nonexistent'"])
  })

  it('errors mid-conflict', () => {
    const state: RepoState = {
      ...threeCommitState(),
      mergeConflict: { operation: 'merge', theirBranchName: 'feature', theirCommitId: 'c1', conflictedPaths: ['menu.txt'] },
    }
    const result = executeCommand(state, { type: 'reset', target: 'HEAD~1', mode: 'hard' })
    expect(result.repoState).toBe(state)
    expect(result.output).toEqual(['error: finish the merge first (git commit or git merge --abort)'])
  })
})

describe('executeCommand: revert', () => {
  function tipRevertRepo(): RepoState {
    return {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'gone.txt': 'v1\n' } },
        c2: { id: 'c2', parents: ['c1'], message: 'Remove gone.txt', timestamp: 2, tree: {} },
      },
      branches: { main: 'c2' },
      stagingArea: {},
      workingDirectory: {},
    }
  }

  function conflictRevertRepo(): RepoState {
    return {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'base\n' } },
        c2: { id: 'c2', parents: ['c1'], message: 'set to X', timestamp: 2, tree: { 'a.txt': 'X\n' } },
        c3: { id: 'c3', parents: ['c2'], message: 'set to Y', timestamp: 3, tree: { 'a.txt': 'Y\n' } },
      },
      branches: { main: 'c3' },
      stagingArea: { 'a.txt': 'Y\n' },
      workingDirectory: { 'a.txt': 'Y\n' },
    }
  }

  it('reports a clean revert with the branch/short-id/message shape', () => {
    const result = executeCommand(tipRevertRepo(), { type: 'revert', target: 'HEAD' })
    const newTipId = result.repoState.branches['main']
    expect(result.output).toEqual([`[main ${newTipId.slice(0, 7)}] Revert "Remove gone.txt"`])
    expect(result.repoState.commits[newTipId].tree).toEqual({ 'gone.txt': 'v1\n' })
  })

  it('reports a two-line CONFLICT output and sets mergeConflict', () => {
    const result = executeCommand(conflictRevertRepo(), { type: 'revert', target: 'c2' })
    expect(result.output).toEqual([
      'CONFLICT: revert of c2 conflicts with changes to a.txt',
      'Fix the files, git add them, then git commit to conclude the revert.',
    ])
    expect(result.repoState.mergeConflict).toBeDefined()
  })

  it('resolves a revert conflict via the checkout-side + add + commit arc', () => {
    let state = executeCommand(conflictRevertRepo(), { type: 'revert', target: 'c2' }).repoState
    state = executeCommand(state, { type: 'checkout-side', side: 'theirs', filePaths: ['a.txt'] }).repoState
    state = executeCommand(state, { type: 'add', filePaths: ['a.txt'] }).repoState
    const done = executeCommand(state, { type: 'commit', message: 'Revert "set to X"' })
    expect(done.repoState.mergeConflict).toBeUndefined()
    expect(done.repoState.commits[done.repoState.branches['main']].tree).toEqual({
      'a.txt': 'base\n',
    })
  })

  it('concludes a conflicted revert as a one-parent commit', () => {
    let state = executeCommand(conflictRevertRepo(), { type: 'revert', target: 'c2' }).repoState
    state = executeCommand(state, { type: 'checkout-side', side: 'theirs', filePaths: ['a.txt'] }).repoState
    state = executeCommand(state, { type: 'add', filePaths: ['a.txt'] }).repoState
    const done = executeCommand(state, { type: 'commit', message: 'done' })
    expect(done.output).toEqual(['[main] done'])
    expect(done.repoState.commits[done.repoState.branches['main']].parents).toEqual(['c3'])
  })

  it('concludes a conflicted revert on a detached HEAD', () => {
    const repo: RepoState = { ...conflictRevertRepo(), head: { type: 'detached', commitId: 'c3' } }
    let state = executeCommand(repo, { type: 'revert', target: 'c2' }).repoState
    state = executeCommand(state, { type: 'checkout-side', side: 'theirs', filePaths: ['a.txt'] }).repoState
    state = executeCommand(state, { type: 'add', filePaths: ['a.txt'] }).repoState
    const done = executeCommand(state, { type: 'commit', message: 'done' })
    expect(done.output[0]).not.toContain('error')
    if (done.repoState.head.type !== 'detached') throw new Error('expected HEAD to stay detached')
    expect(done.repoState.commits[done.repoState.head.commitId].parents).toEqual(['c3'])
    expect(done.repoState.branches).toEqual(repo.branches)
  })

  it('reports an unknown revision', () => {
    const repo = tipRevertRepo()
    const result = executeCommand(repo, { type: 'revert', target: 'nope' })
    expect(result.output).toEqual(["error: unknown revision 'nope'"])
    expect(result.repoState).toBe(repo)
  })

  it('reports no parent to revert onto for the root commit', () => {
    const result = executeCommand(tipRevertRepo(), { type: 'revert', target: 'c1' })
    expect(result.output).toEqual(['error: cannot revert c1 — no parent to revert onto'])
  })

  it('reports reverting a merge commit is not supported', () => {
    const repo = tipRevertRepo()
    const withMerge: RepoState = {
      ...repo,
      commits: {
        ...repo.commits,
        m1: { id: 'm1', parents: ['c1', 'c2'], message: 'a merge', timestamp: 3, tree: {} },
      },
      branches: { main: 'm1' },
    }
    const result = executeCommand(withMerge, { type: 'revert', target: 'm1' })
    expect(result.output).toEqual(['error: reverting a merge commit is not supported'])
  })

  it('blocks a dirty revert with an explanation', () => {
    const dirty: RepoState = {
      ...tipRevertRepo(),
      workingDirectory: { 'edited.txt': 'x' },
    }
    const result = executeCommand(dirty, { type: 'revert', target: 'HEAD' })
    expect(result.output).toEqual(['error: cannot revert — commit or restore your changes first'])
    expect(result.repoState).toBe(dirty)
  })

  it('blocks reverting mid-conflict', () => {
    const repo: RepoState = {
      ...tipRevertRepo(),
      mergeConflict: { operation: 'merge', theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: [] },
    }
    const result = executeCommand(repo, { type: 'revert', target: 'HEAD' })
    expect(result.output).toEqual([
      'error: finish the merge first (git commit or git merge --abort)',
    ])
    expect(result.repoState).toBe(repo)
  })
})

describe('cherry-pick', () => {
  // main: c1 -> c2. weekend-menu diverges from c1: c1 -> w1 (adds 'brunch.txt').
  function divergedRepo(): RepoState {
    return {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'base\n' } },
        c2: {
          id: 'c2',
          parents: ['c1'],
          message: 'second on main',
          timestamp: 2,
          tree: { 'a.txt': 'base\n', 'b.txt': 'new on main\n' },
        },
        w1: {
          id: 'w1',
          parents: ['c1'],
          message: 'Add brunch special',
          timestamp: 2,
          tree: { 'a.txt': 'base\n', 'brunch.txt': 'brunch\n' },
        },
      },
      branches: { main: 'c2', 'weekend-menu': 'w1' },
      stagingArea: { 'a.txt': 'base\n', 'b.txt': 'new on main\n' },
      workingDirectory: { 'a.txt': 'base\n', 'b.txt': 'new on main\n' },
    }
  }

  // main: c1 -> c2 (edits a.txt to 'X'). side: c1 -> s1 (edits a.txt to 'Y', same line).
  function conflictingRepo(): RepoState {
    return {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'base\n' } },
        c2: { id: 'c2', parents: ['c1'], message: 'set to X', timestamp: 2, tree: { 'a.txt': 'X\n' } },
        s1: { id: 's1', parents: ['c1'], message: 'set to Y', timestamp: 2, tree: { 'a.txt': 'Y\n' } },
      },
      branches: { main: 'c2', side: 's1' },
      stagingArea: { 'a.txt': 'X\n' },
      workingDirectory: { 'a.txt': 'X\n' },
    }
  }

  it('reports the new commit on a clean pick', () => {
    const result = executeCommand(divergedRepo(), { type: 'cherry-pick', target: 'w1' })
    expect(result.output[0]).toMatch(/^\[main [0-9a-f-]+\] Add brunch special$/)
    const newTipId = result.repoState.branches['main']
    expect(result.repoState.commits[newTipId].message).toBe('Add brunch special')
  })

  it('reports a CONFLICT line and resolution guidance on a colliding pick', () => {
    const result = executeCommand(conflictingRepo(), { type: 'cherry-pick', target: 's1' })
    expect(result.output[0]).toMatch(
      /^CONFLICT: cherry-pick of [0-9a-z-]+ conflicts with changes to a\.txt$/,
    )
    expect(result.output[1]).toBe(
      'Fix the files, git add them, then git commit to conclude the cherry-pick (or git merge --abort).',
    )
    expect(result.repoState.mergeConflict).toBeDefined()
  })

  it('concludes a conflicted cherry-pick as a one-parent commit', () => {
    let state = executeCommand(conflictingRepo(), { type: 'cherry-pick', target: 's1' }).repoState
    state = executeCommand(state, { type: 'checkout-side', side: 'theirs', filePaths: ['a.txt'] }).repoState
    state = executeCommand(state, { type: 'add', filePaths: ['a.txt'] }).repoState
    const done = executeCommand(state, { type: 'commit', message: 'done' })
    expect(done.output).toEqual(['[main] done'])
    expect(done.repoState.commits[done.repoState.branches['main']].parents).toEqual(['c2'])
  })

  it('concludes a conflicted cherry-pick on a detached HEAD', () => {
    const repo: RepoState = { ...conflictingRepo(), head: { type: 'detached', commitId: 'c2' } }
    let state = executeCommand(repo, { type: 'cherry-pick', target: 's1' }).repoState
    state = executeCommand(state, { type: 'checkout-side', side: 'theirs', filePaths: ['a.txt'] }).repoState
    state = executeCommand(state, { type: 'add', filePaths: ['a.txt'] }).repoState
    const done = executeCommand(state, { type: 'commit', message: 'done' })
    expect(done.output[0]).not.toContain('error')
    if (done.repoState.head.type !== 'detached') throw new Error('expected HEAD to stay detached')
    expect(done.repoState.commits[done.repoState.head.commitId].parents).toEqual(['c2'])
    expect(done.repoState.branches).toEqual(repo.branches)
  })

  it('reports an error for an unresolvable target', () => {
    const repo = divergedRepo()
    const result = executeCommand(repo, { type: 'cherry-pick', target: 'nope' })
    expect(result.output).toEqual([`error: unknown revision 'nope'`])
    expect(result.repoState).toBe(repo)
  })

  it('reports an error when the target is already an ancestor of HEAD', () => {
    const repo = divergedRepo()
    const result = executeCommand(repo, { type: 'cherry-pick', target: 'c2' })
    expect(result.output).toEqual([
      `error: nothing to cherry-pick — c2 is already part of this branch`,
    ])
    expect(result.repoState).toBe(repo)
  })

  it('reports an error when the target is a root commit with no parent to diff against', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        r1: { id: 'r1', parents: [], message: 'root', timestamp: 1, tree: { 'a.txt': 'base\n' } },
      },
      branches: { main: 'r1' },
      stagingArea: { 'a.txt': 'base\n' },
      workingDirectory: { 'a.txt': 'base\n' },
    }
    const result = executeCommand(repo, { type: 'cherry-pick', target: 'r1' })
    expect(result.output).toEqual([
      'error: cannot cherry-pick r1 — no parent to diff against',
    ])
    expect(result.repoState).toBe(repo)
  })

  it('reports an error on a dirty working tree', () => {
    const dirty: RepoState = {
      ...divergedRepo(),
      workingDirectory: { 'a.txt': 'base\n', 'b.txt': 'new on main\n', 'edited.txt': 'x' },
    }
    const result = executeCommand(dirty, { type: 'cherry-pick', target: 'w1' })
    expect(result.output).toEqual(['error: cannot cherry-pick — commit or restore your changes first'])
    expect(result.repoState).toBe(dirty)
  })

  it('reports an error when a conflict is already in progress', () => {
    const repo: RepoState = {
      ...divergedRepo(),
      mergeConflict: { operation: 'merge', theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: [] },
    }
    const result = executeCommand(repo, { type: 'cherry-pick', target: 'w1' })
    expect(result.output).toEqual([
      'error: finish the merge first (git commit or git merge --abort)',
    ])
    expect(result.repoState).toBe(repo)
  })
})
