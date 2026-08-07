import { describe, expect, it } from 'vitest'
import { validateGoalState } from './validateGoalState'
import { add, commit, createEmptyRepo, init } from '../git-engine'
import type { RepoState } from '../git-engine'
import type { TargetStateDescriptor } from '../lesson-content'

describe('validateGoalState', () => {
  describe('Unit-1-shaped: single branch, real engine output', () => {
    function buildInitializedRepo(): RepoState {
      let repo = init(createEmptyRepo())
      repo = { ...repo, workingDirectory: { 'readme.md': 'hello' } }
      repo = add(repo, ['readme.md'])
      repo = commit(repo, 'add readme')
      return repo
    }

    it('passes when the branch tip tree and HEAD match the target exactly', () => {
      const repo = buildInitializedRepo()
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'readme.md': 'hello' } } },
        head: { type: 'branch', branchName: 'main' },
      }
      expect(validateGoalState(repo, target)).toBe(true)
    })

    it('fails when the branch tip tree has different file content', () => {
      const repo = buildInitializedRepo()
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'readme.md': 'goodbye' } } },
        head: { type: 'branch', branchName: 'main' },
      }
      expect(validateGoalState(repo, target)).toBe(false)
    })

    it('fails when HEAD is on the wrong branch', () => {
      const repo = buildInitializedRepo()
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'readme.md': 'hello' } } },
        head: { type: 'branch', branchName: 'other' },
      }
      expect(validateGoalState(repo, target)).toBe(false)
    })
  })

  describe('structural, sequence-independent pass', () => {
    it('passes for two different command sequences that reach the same final tree', () => {
      let repoA = init(createEmptyRepo('main'))
      repoA = { ...repoA, workingDirectory: { 'a.txt': '1', 'b.txt': '2' } }
      repoA = add(repoA, ['a.txt', 'b.txt'])
      repoA = commit(repoA, 'first commit')

      let repoB = init(createEmptyRepo('main'))
      repoB = { ...repoB, workingDirectory: { 'b.txt': '2' } }
      repoB = add(repoB, ['b.txt'])
      repoB = commit(repoB, 'add b')
      repoB = { ...repoB, workingDirectory: { ...repoB.workingDirectory, 'a.txt': '1' } }
      repoB = add(repoB, ['a.txt'])
      repoB = commit(repoB, 'add a')

      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'a.txt': '1', 'b.txt': '2' } } },
        head: { type: 'branch', branchName: 'main' },
      }

      expect(validateGoalState(repoA, target)).toBe(true)
      expect(validateGoalState(repoB, target)).toBe(true)
    })
  })

  describe('Unit-2-shaped: hand-built multi-branch fixtures', () => {
    function twoBranchRepo(): RepoState {
      const base = createEmptyRepo('main')
      return {
        ...base,
        commits: {
          'commit-main': {
            id: 'commit-main',
            parents: [],
            message: 'on main',
            timestamp: 0,
            tree: { 'shared.txt': 'from main' },
          },
          'commit-feature': {
            id: 'commit-feature',
            parents: [],
            message: 'on feature',
            timestamp: 0,
            tree: { 'shared.txt': 'from feature' },
          },
        },
        branches: { main: 'commit-main', feature: 'commit-feature' },
        head: { type: 'branch', branchName: 'feature' },
      }
    }

    it('passes when target names only one of the two branches', () => {
      const repo = twoBranchRepo()
      const target: TargetStateDescriptor = {
        branches: { feature: { tree: { 'shared.txt': 'from feature' } } },
        head: { type: 'branch', branchName: 'feature' },
      }
      expect(validateGoalState(repo, target)).toBe(true)
    })

    it('passes when target names both branches with correct trees', () => {
      const repo = twoBranchRepo()
      const target: TargetStateDescriptor = {
        branches: {
          main: { tree: { 'shared.txt': 'from main' } },
          feature: { tree: { 'shared.txt': 'from feature' } },
        },
        head: { type: 'branch', branchName: 'feature' },
      }
      expect(validateGoalState(repo, target)).toBe(true)
    })

    it('passes when an extra, unlisted branch is present', () => {
      const repo: RepoState = {
        ...twoBranchRepo(),
        branches: { main: 'commit-main', feature: 'commit-feature', scratch: 'commit-main' },
      }
      const target: TargetStateDescriptor = {
        branches: { feature: { tree: { 'shared.txt': 'from feature' } } },
        head: { type: 'branch', branchName: 'feature' },
      }
      expect(validateGoalState(repo, target)).toBe(true)
    })
  })

  describe('failure cases', () => {
    it('fails when the branch tip tree has an extra file not in the target', () => {
      const repo = init(createEmptyRepo('main'))
      const withCommit = commit(
        add({ ...repo, workingDirectory: { 'a.txt': '1', 'extra.txt': 'x' } }, ['a.txt', 'extra.txt']),
        'commit',
      )
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'a.txt': '1' } } },
        head: { type: 'branch', branchName: 'main' },
      }
      expect(validateGoalState(withCommit, target)).toBe(false)
    })

    it('fails when the target names a branch that does not exist', () => {
      const repo = init(createEmptyRepo('main'))
      const target: TargetStateDescriptor = {
        branches: { 'never-created': { tree: {} } },
        head: { type: 'branch', branchName: 'main' },
      }
      expect(validateGoalState(repo, target)).toBe(false)
    })

    it('fails when HEAD is detached but target wants a branch', () => {
      const repo = init(createEmptyRepo('main'))
      const withCommit = commit(
        add({ ...repo, workingDirectory: { 'a.txt': '1' } }, ['a.txt']),
        'commit',
      )
      const detached: RepoState = {
        ...withCommit,
        head: { type: 'detached', commitId: withCommit.branches['main'] },
      }
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'a.txt': '1' } } },
        head: { type: 'branch', branchName: 'main' },
      }
      expect(validateGoalState(detached, target)).toBe(false)
    })

    it('fails when HEAD is on a branch but target wants detached', () => {
      const repo = init(createEmptyRepo('main'))
      const withCommit = commit(
        add({ ...repo, workingDirectory: { 'a.txt': '1' } }, ['a.txt']),
        'commit',
      )
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'a.txt': '1' } } },
        head: { type: 'detached' },
      }
      expect(validateGoalState(withCommit, target)).toBe(false)
    })
  })
})

describe('validateGoalState: stagingArea', () => {
  const baseTarget: TargetStateDescriptor = {
    branches: {},
    head: { type: 'branch', branchName: 'main' },
  }

  function repoWithStaging(stagingArea: Record<string, string>): RepoState {
    return { ...createEmptyRepo(), stagingArea }
  }

  it('passes when the staging area matches exactly', () => {
    expect(
      validateGoalState(repoWithStaging({ 'a.txt': 'a' }), {
        ...baseTarget,
        stagingArea: { 'a.txt': 'a' },
      }),
    ).toBe(true)
  })

  it('fails when a required file is missing from staging', () => {
    expect(
      validateGoalState(repoWithStaging({}), {
        ...baseTarget,
        stagingArea: { 'a.txt': 'a' },
      }),
    ).toBe(false)
  })

  it('fails when an extra file is staged', () => {
    expect(
      validateGoalState(repoWithStaging({ 'a.txt': 'a', 'extra.txt': 'x' }), {
        ...baseTarget,
        stagingArea: { 'a.txt': 'a' },
      }),
    ).toBe(false)
  })

  it('fails when a staged file has the wrong content', () => {
    expect(
      validateGoalState(repoWithStaging({ 'a.txt': 'wrong' }), {
        ...baseTarget,
        stagingArea: { 'a.txt': 'a' },
      }),
    ).toBe(false)
  })

  it('ignores the staging area when the target omits it', () => {
    expect(validateGoalState(repoWithStaging({ 'x.txt': 'y' }), baseTarget)).toBe(true)
  })
})

describe('validateGoalState: remoteBranches', () => {
  function repoWithOrigin(remoteTipTree: Record<string, string>): RepoState {
    return {
      ...createEmptyRepo(),
      remotes: {
        origin: {
          commits: {
            r1: { id: 'r1', parents: [], message: 'remote', timestamp: 1, tree: remoteTipTree },
          },
          branches: { main: 'r1' },
        },
      },
    }
  }

  const target: TargetStateDescriptor = {
    branches: {},
    head: { type: 'branch', branchName: 'main' },
    remoteBranches: { 'origin/main': { tree: { 'a.txt': 'a' } } },
  }

  it('passes when the remote branch tip tree matches', () => {
    expect(validateGoalState(repoWithOrigin({ 'a.txt': 'a' }), target)).toBe(true)
  })

  it('fails on wrong tree, missing branch, or missing remote', () => {
    expect(validateGoalState(repoWithOrigin({ 'a.txt': 'wrong' }), target)).toBe(false)
    expect(
      validateGoalState(createEmptyRepo(), target),
    ).toBe(false)
  })

  it('ignores remotes when the target omits the field', () => {
    expect(
      validateGoalState(repoWithOrigin({ 'x.txt': 'y' }), {
        branches: {},
        head: { type: 'branch', branchName: 'main' },
      }),
    ).toBe(true)
  })
})

describe('validateGoalState: remotes', () => {
  const target: TargetStateDescriptor = {
    branches: {},
    head: { type: 'branch', branchName: 'main' },
    remotes: ['origin'],
  }

  it('passes when the named remote exists, regardless of its contents', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      remotes: { origin: { commits: {}, branches: {} } },
    }
    expect(validateGoalState(repo, target)).toBe(true)
  })

  it('fails when the named remote does not exist', () => {
    expect(validateGoalState(createEmptyRepo(), target)).toBe(false)
  })

  it('ignores remotes when the target omits the field', () => {
    expect(
      validateGoalState(createEmptyRepo(), {
        branches: {},
        head: { type: 'branch', branchName: 'main' },
      }),
    ).toBe(true)
  })
})

describe('validateGoalState: deletedRemoteBranches', () => {
  function repoWithOrigin(branches: Record<string, string>): RepoState {
    return {
      ...createEmptyRepo(),
      remotes: {
        origin: {
          commits: {},
          branches,
        },
      },
    }
  }

  it('passes when the named remote branch is absent', () => {
    const repo = repoWithOrigin({ main: 'c1' })
    const target: TargetStateDescriptor = {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
      deletedRemoteBranches: ['origin/experiment'],
    }
    expect(validateGoalState(repo, target)).toBe(true)
  })

  it('fails when the named remote branch still exists', () => {
    const repo = repoWithOrigin({ main: 'c1', experiment: 'c1' })
    const target: TargetStateDescriptor = {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
      deletedRemoteBranches: ['origin/experiment'],
    }
    expect(validateGoalState(repo, target)).toBe(false)
  })

  it('passes when the named remote does not exist at all', () => {
    const repo: RepoState = { ...createEmptyRepo() }
    const target: TargetStateDescriptor = {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
      deletedRemoteBranches: ['origin/experiment'],
    }
    expect(validateGoalState(repo, target)).toBe(true)
  })

  it('ignores deletedRemoteBranches when the target omits the field', () => {
    const repo = repoWithOrigin({ main: 'c1', experiment: 'c1' })
    const target: TargetStateDescriptor = {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
    }
    expect(validateGoalState(repo, target)).toBe(true)
  })
})

describe('validateGoalState: tags', () => {
  function baseRepo(): RepoState {
    let repo = init(createEmptyRepo())
    repo = { ...repo, workingDirectory: { 'readme.md': 'hello' } }
    repo = add(repo, ['readme.md'])
    return commit(repo, 'add readme')
  }

  function baseTarget(): TargetStateDescriptor {
    return {
      branches: { main: { tree: { 'readme.md': 'hello' } } },
      head: { type: 'branch', branchName: 'main' },
    }
  }

  it('passes when every listed tag exists, regardless of what it points at', () => {
    const commitId = Object.keys(baseRepo().commits)[0]
    const repo: RepoState = { ...baseRepo(), tags: { v1: commitId } }
    const target: TargetStateDescriptor = { ...baseTarget(), tags: ['v1'] }
    expect(validateGoalState(repo, target)).toBe(true)
  })

  it('fails when a listed tag does not exist', () => {
    const repo = baseRepo()
    const target: TargetStateDescriptor = { ...baseTarget(), tags: ['v1'] }
    expect(validateGoalState(repo, target)).toBe(false)
  })

  it('ignores tags not listed in the target', () => {
    const commitId = Object.keys(baseRepo().commits)[0]
    const repo: RepoState = { ...baseRepo(), tags: { unrelated: commitId } }
    expect(validateGoalState(repo, baseTarget())).toBe(true)
  })
})
