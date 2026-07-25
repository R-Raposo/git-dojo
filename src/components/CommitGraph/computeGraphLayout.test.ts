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
      rowCount: 0,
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
    expect(layout.rowCount).toBe(3)
    expect(layout.nodes).toEqual([
      { commitId: 'c', message: 'third', parents: ['b'], lane: 0, depth: 2, row: 0 },
      { commitId: 'b', message: 'second', parents: ['a'], lane: 0, depth: 1, row: 1 },
      { commitId: 'a', message: 'root', parents: [], lane: 0, depth: 0, row: 2 },
    ])
    expect(layout.edges).toEqual([
      { childId: 'c', parentId: 'b' },
      { childId: 'b', parentId: 'a' },
    ])
  })

  it('gives same-depth diverging branches distinct, non-overlapping rows', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: {
          id: 'b',
          parents: ['a'],
          message: 'Update the weekend specials board copy',
          timestamp: 2,
          tree: {},
        },
        c: {
          id: 'c',
          parents: ['a'],
          message: 'Dial in the espresso timing',
          timestamp: 2,
          tree: {},
        },
        d: {
          id: 'd',
          parents: ['a'],
          message: 'Bump the price of the seasonal latte',
          timestamp: 2,
          tree: {},
        },
      },
      branches: { 'weekend-menu': 'b', 'recipes-update': 'c', 'price-hike': 'd' },
      head: { type: 'branch', branchName: 'weekend-menu' },
    })

    const layout = computeGraphLayout(repo)
    const byId = Object.fromEntries(layout.nodes.map((n) => [n.commitId, n]))

    // b, c, d all sit at the same depth (1) — each must still get its own row.
    expect(byId.b.depth).toBe(byId.c.depth)
    expect(byId.c.depth).toBe(byId.d.depth)
    const rows = [byId.b.row, byId.c.row, byId.d.row]
    expect(new Set(rows).size).toBe(3)

    // root 'a' is the oldest commit, so it must own the very last row.
    expect(byId.a.row).toBe(3)
    expect(layout.rowCount).toBe(4)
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

  it('assigns separate lanes to diverging branches and reunites at the shared ancestor', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'main work', timestamp: 2, tree: {} },
        c: { id: 'c', parents: ['a'], message: 'feature work', timestamp: 2, tree: {} },
      },
      branches: { main: 'b', feature: 'c' },
      head: { type: 'branch', branchName: 'main' },
    })

    const layout = computeGraphLayout(repo)
    const byId = Object.fromEntries(layout.nodes.map((n) => [n.commitId, n]))

    expect(layout.laneCount).toBe(2)
    expect(byId.c.lane).toBe(0) // 'feature' sorts before 'main', processed first
    expect(byId.a.lane).toBe(0) // claimed by 'feature''s walk before 'main' reaches it
    expect(byId.b.lane).toBe(1)
  })

  it('gives a merge commit one edge per parent', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'main work', timestamp: 2, tree: {} },
        c: { id: 'c', parents: ['a'], message: 'feature work', timestamp: 2, tree: {} },
        m: {
          id: 'm',
          parents: ['b', 'c'],
          message: 'merge feature',
          timestamp: 3,
          tree: {},
        },
      },
      branches: { main: 'm' },
      head: { type: 'branch', branchName: 'main' },
    })

    const layout = computeGraphLayout(repo)

    expect(layout.edges).toHaveLength(4)
    expect(layout.edges).toEqual(
      expect.arrayContaining([
        { childId: 'm', parentId: 'b' },
        { childId: 'm', parentId: 'c' },
      ]),
    )
    expect(layout.laneCount).toBe(2)
  })

  it('gives the second parent of a merge its own lane when its branch has been deleted', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'main work', timestamp: 2, tree: {} },
        d: { id: 'd', parents: ['a'], message: 'feature work 1', timestamp: 2, tree: {} },
        e: { id: 'e', parents: ['d'], message: 'feature work 2', timestamp: 3, tree: {} },
        m: {
          id: 'm',
          parents: ['b', 'e'],
          message: 'merge feature',
          timestamp: 4,
          tree: {},
        },
      },
      // 'feature' branch has already been deleted after merging.
      branches: { main: 'm' },
      head: { type: 'branch', branchName: 'main' },
    })

    const layout = computeGraphLayout(repo)
    const byId = Object.fromEntries(layout.nodes.map((n) => [n.commitId, n]))

    expect(byId.m.lane).toBe(byId.b.lane)
    expect(byId.e.lane).not.toBe(byId.m.lane)
    expect(byId.e.lane).toBe(byId.d.lane)
    expect(layout.laneCount).toBe(2)
  })

  it('labels a detached HEAD on its own commit, separate from any branch label', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
      },
      branches: { main: 'b' },
      head: { type: 'detached', commitId: 'a' },
    })

    const layout = computeGraphLayout(repo)

    expect(layout.labels).toEqual(
      expect.arrayContaining([
        { text: 'main', commitId: 'b', kind: 'branch', lane: 0 },
        { text: 'HEAD', commitId: 'a', kind: 'head', lane: 0 },
      ]),
    )
    expect(layout.laneCount).toBe(1)
  })

  it('labels remote-tracking branches distinctly from local branches', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
      remoteTrackingBranches: { 'origin/main': 'b' },
    })

    const layout = computeGraphLayout(repo)

    expect(layout.labels).toEqual(
      expect.arrayContaining([
        { text: 'origin/main', commitId: 'b', kind: 'remote-tracking', lane: 1 },
      ]),
    )
    expect(layout.nodes).toHaveLength(2)
  })
})

describe('computeGraphLayout: tag labels', () => {
  it('emits a label for each tag, sorted by name, pointing at its commit', () => {
    const repo = repoWith({
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
      tags: { v2: 'c1', v1: 'c1' },
    })
    const layout = computeGraphLayout(repo)
    const tagLabels = layout.labels.filter((label) => label.kind === 'tag')
    expect(tagLabels.map((label) => label.text)).toEqual(['v1', 'v2'])
    expect(tagLabels.every((label) => label.commitId === 'c1')).toBe(true)
  })

  it('emits no tag labels when tags is absent', () => {
    const repo = repoWith({
      commits: { c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: {} } },
      branches: { main: 'c1' },
    })
    const layout = computeGraphLayout(repo)
    expect(layout.labels.some((label) => label.kind === 'tag')).toBe(false)
  })
})
