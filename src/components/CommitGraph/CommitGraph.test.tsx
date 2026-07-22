import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CommitGraph from './CommitGraph'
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

describe('CommitGraph', () => {
  it('shows an empty-state message for a repo with no commits', () => {
    render(<CommitGraph repoState={repoWith({})} />)
    expect(screen.getByText('No commits yet.')).toBeInTheDocument()
  })

  it('renders one node per commit, with its message', () => {
    const repo = repoWith({
      commits: {
        a: {
          id: 'a',
          parents: [],
          message: 'initial commit',
          timestamp: 1,
          tree: {},
        },
      },
      branches: { main: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(container.querySelectorAll('circle')).toHaveLength(1)
    expect(screen.getByText('initial commit')).toBeInTheDocument()
  })

  it('renders one line per parent link', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
      },
      branches: { main: 'b' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(container.querySelectorAll('circle')).toHaveLength(2)
    expect(container.querySelectorAll('line')).toHaveLength(1)
  })

  it('shows the branch name and HEAD next to the branch tip', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
    })

    render(<CommitGraph repoState={repo} />)

    expect(screen.getByText('main')).toBeInTheDocument()
    expect(screen.getByText('HEAD')).toBeInTheDocument()
  })

  it('gives diverging branches distinct lane colors', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'main work', timestamp: 2, tree: {} },
        c: { id: 'c', parents: ['a'], message: 'feature work', timestamp: 2, tree: {} },
      },
      branches: { main: 'b', feature: 'c' },
      head: { type: 'branch', branchName: 'main' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const circles = Array.from(container.querySelectorAll('circle'))
    const fills = new Set(circles.map((circle) => circle.getAttribute('fill')))
    expect(fills.size).toBeGreaterThan(1)
  })

  it('marks a remote-tracking label distinctly from a local branch label', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      remoteTrackingBranches: { 'origin/main': 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(
      container.querySelector('.commit-graph-label-remote-tracking'),
    ).not.toBeNull()
    expect(container.querySelector('.commit-graph-label-branch')).not.toBeNull()
  })

  it('places same-depth diverging branches on visually distinct rows', () => {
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

    const { container } = render(<CommitGraph repoState={repo} />)

    const circles = Array.from(container.querySelectorAll('circle'))
    expect(circles).toHaveLength(4)
    const centerYs = circles.map((circle) => Number(circle.getAttribute('cy')))
    // Every node gets its own row now, so all four y-coordinates are unique.
    expect(new Set(centerYs).size).toBe(4)
  })

  it('marks a two-parent commit node as a merge junction', () => {
    const repo = repoWith({
      commits: {
        root: { id: 'root', parents: [], message: 'root', timestamp: 0, tree: {} },
        a: { id: 'a', parents: ['root'], message: 'a', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['root'], message: 'b', timestamp: 1, tree: {} },
        merge: {
          id: 'merge',
          parents: ['a', 'b'],
          message: 'merge a into main',
          timestamp: 2,
          tree: {},
        },
      },
      branches: { main: 'merge' },
      head: { type: 'branch', branchName: 'main' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const mergeCircle = container.querySelector('circle.commit-graph-node-merge')
    expect(mergeCircle).not.toBeNull()

    const regularCircles = container.querySelectorAll(
      'circle.commit-graph-node:not(.commit-graph-node-merge)',
    )
    expect(regularCircles).toHaveLength(3)
  })
})
