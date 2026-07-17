import { describe, expect, it } from 'vitest'
import { computeGraphLayout } from './computeGraphLayout'
import type { RepoState } from '../../git-engine'

function repoWith(overrides: Partial<RepoState>): RepoState {
  return {
    commits: {},
    branches: {},
    head: { type: 'branch', branchName: 'main' },
    workingDirectory: {},
    stagingArea: {},
    remotes: {},
    remoteTrackingBranches: {},
    ...overrides,
  }
}

describe('computeGraphLayout', () => {
  it('returns an empty layout for a repo with no commits', () => {
    const layout = computeGraphLayout(repoWith({}))
    expect(layout).toEqual({
      nodes: [],
      edges: [],
      labels: [],
      laneCount: 0,
      maxDepth: 0,
    })
  })

  it('lays out a linear history in a single lane, newest first', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
        c: { id: 'c', parents: ['b'], message: 'third', timestamp: 3, tree: {} },
      },
      branches: { main: 'c' },
      head: { type: 'branch', branchName: 'main' },
    })

    const layout = computeGraphLayout(repo)

    expect(layout.laneCount).toBe(1)
    expect(layout.maxDepth).toBe(2)
    expect(layout.nodes).toEqual([
      { commitId: 'c', message: 'third', parents: ['b'], lane: 0, depth: 2 },
      { commitId: 'b', message: 'second', parents: ['a'], lane: 0, depth: 1 },
      { commitId: 'a', message: 'root', parents: [], lane: 0, depth: 0 },
    ])
    expect(layout.edges).toEqual([
      { childId: 'c', parentId: 'b' },
      { childId: 'b', parentId: 'a' },
    ])
  })

  it('labels the branch tip and HEAD when HEAD points at that branch', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
    })

    const layout = computeGraphLayout(repo)

    expect(layout.labels).toEqual([
      { text: 'main', commitId: 'a', kind: 'branch', lane: 0 },
      { text: 'HEAD', commitId: 'a', kind: 'head', lane: 0 },
    ])
  })
})
