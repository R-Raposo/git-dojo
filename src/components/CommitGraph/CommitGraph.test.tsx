import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CommitGraph from './CommitGraph'
import type { RepoState } from '../../git-engine'
import { MAX_SCALE, MIN_SCALE, clampPan, zoomIn } from './zoomPan'

function readTransform(container: HTMLElement): {
  scale: number
  tx: number
  ty: number
} {
  const g = container.querySelector('.commit-graph-transform')!
  const match = g
    .getAttribute('transform')!
    .match(/translate\(([-\d.]+),([-\d.]+)\) scale\(([-\d.]+)\)/)!
  return { tx: Number(match[1]), ty: Number(match[2]), scale: Number(match[3]) }
}

function readViewBoxSize(container: HTMLElement): {
  width: number
  height: number
} {
  const svg = container.querySelector('svg')!
  const [, , width, height] = svg
    .getAttribute('viewBox')!
    .split(' ')
    .map(Number)
  return { width, height }
}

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
        b: {
          id: 'b',
          parents: ['a'],
          message: 'second',
          timestamp: 2,
          tree: {},
        },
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
        b: {
          id: 'b',
          parents: ['a'],
          message: 'main work',
          timestamp: 2,
          tree: {},
        },
        c: {
          id: 'c',
          parents: ['a'],
          message: 'feature work',
          timestamp: 2,
          tree: {},
        },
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
      branches: {
        'weekend-menu': 'b',
        'recipes-update': 'c',
        'price-hike': 'd',
      },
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
        root: {
          id: 'root',
          parents: [],
          message: 'root',
          timestamp: 0,
          tree: {},
        },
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

    const mergeCircle = container.querySelector(
      'circle.commit-graph-node-merge',
    )
    expect(mergeCircle).not.toBeNull()

    const regularCircles = container.querySelectorAll(
      'circle.commit-graph-node:not(.commit-graph-node-merge)',
    )
    expect(regularCircles).toHaveLength(3)
  })

  it('renders a pill background behind each node, tinted with its lane color', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const pill = container.querySelector('.commit-graph-node-pill')
    const circle = container.querySelector('circle.commit-graph-node')
    expect(pill).not.toBeNull()
    expect(pill!.getAttribute('fill')).toBe(circle!.getAttribute('fill'))
    expect(pill!.getAttribute('fill-opacity')).toBe('0.35')
  })

  it('renders the pill as a true capsule (rx = half its height)', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const pill = container.querySelector('.commit-graph-node-pill')!
    const height = Number(pill.getAttribute('height'))
    const rx = Number(pill.getAttribute('rx'))
    expect(rx).toBeCloseTo(height / 2)
  })

  it('sizes the pill wider for a longer commit message', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'short', timestamp: 1, tree: {} },
        b: {
          id: 'b',
          parents: ['a'],
          message: 'a much, much longer commit message than the other one',
          timestamp: 2,
          tree: {},
        },
      },
      branches: { main: 'b' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const pills = Array.from(
      container.querySelectorAll('.commit-graph-node-pill'),
    )
    expect(pills).toHaveLength(2)
    const widths = pills.map((pill) => Number(pill.getAttribute('width')))
    expect(Math.max(...widths)).toBeGreaterThan(Math.min(...widths))
  })

  it('renders the pill before the node circle in DOM order, so it paints behind it', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const group = container.querySelector('g')!
    const children = Array.from(group.children)
    const pillIndex = children.findIndex((el) =>
      el.classList.contains('commit-graph-node-pill'),
    )
    const circleIndex = children.findIndex((el) => el.tagName === 'circle')
    expect(pillIndex).toBeGreaterThanOrEqual(0)
    expect(pillIndex).toBeLessThan(circleIndex)
  })

  it('does not change merge-commit node styling', () => {
    const repo = repoWith({
      commits: {
        root: {
          id: 'root',
          parents: [],
          message: 'root',
          timestamp: 0,
          tree: {},
        },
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

    expect(
      container.querySelector('circle.commit-graph-node-merge'),
    ).not.toBeNull()
    expect(container.querySelectorAll('.commit-graph-node-pill')).toHaveLength(
      4,
    )
  })

  it('renders a branch pill touching the node pill, with a darker solid fill', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'detached', commitId: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const branchPill = container.querySelector('.commit-graph-branch-pill')
    const nodePill = container.querySelector('.commit-graph-node-pill')
    expect(branchPill).not.toBeNull()
    const branchRight =
      Number(branchPill!.getAttribute('x')) +
      Number(branchPill!.getAttribute('width'))
    // The branch pill overlaps the node pill by 24px (BRANCH_PILL_OVERLAP),
    // rather than stopping exactly at its edge — the overlap band is what
    // lets the node pill's translucent fill blend over the branch pill's
    // solid fill into a visible third tone.
    expect(branchRight).toBeCloseTo(Number(nodePill!.getAttribute('x')) + 24)
    expect(branchPill!.getAttribute('fill')).toBe('#123a63')
    expect(branchPill!.getAttribute('fill')).not.toBe(
      nodePill!.getAttribute('fill'),
    )
    expect(branchPill!.hasAttribute('stroke')).toBe(false)
  })

  it('paints the branch pill before the node pill, so the overlap blends correctly', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'detached', commitId: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const group = container.querySelector('g')!
    const children = Array.from(group.children)
    const branchIndex = children.findIndex((el) =>
      el.classList.contains('commit-graph-branch-pill'),
    )
    const nodePillIndex = children.findIndex((el) =>
      el.classList.contains('commit-graph-node-pill'),
    )
    expect(branchIndex).toBeGreaterThanOrEqual(0)
    expect(branchIndex).toBeLessThan(nodePillIndex)
  })

  it('renders a black-backed gold HEAD pill that does not overlap the branch pill', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const headPill = container.querySelector('.commit-graph-head-pill')
    const nodePill = container.querySelector('.commit-graph-node-pill')
    const branchPill = container.querySelector('.commit-graph-branch-pill')
    expect(headPill).not.toBeNull()
    expect(headPill!.getAttribute('fill')).toBe('#000000')
    expect(headPill!.getAttribute('stroke')).toBe('#e3b341')

    // Right edge aligns with the node pill's left edge (the original,
    // non-overlap-extended seam) — close to the branch name text, not out
    // over the branch pill's wider overlap-extended edge.
    const headRight =
      Number(headPill!.getAttribute('x')) +
      Number(headPill!.getAttribute('width'))
    expect(headRight).toBeCloseTo(Number(nodePill!.getAttribute('x')))

    // No vertical overlap with the branch pill directly below it.
    const headBottom =
      Number(headPill!.getAttribute('y')) +
      Number(headPill!.getAttribute('height'))
    const branchTop = Number(branchPill!.getAttribute('y'))
    expect(headBottom).toBeLessThan(branchTop)
  })

  it('paints the HEAD pill after every node, so it renders on top of the whole graph', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: {
          id: 'b',
          parents: ['a'],
          message: 'second',
          timestamp: 2,
          tree: {},
        },
      },
      branches: { main: 'b' },
      head: { type: 'branch', branchName: 'main' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const svgChildren = Array.from(container.querySelector('svg')!.children)
    const headGroupIndex = svgChildren.findIndex((el) =>
      el.querySelector('.commit-graph-head-pill'),
    )
    const nodeGroupIndices = svgChildren
      .map((el, i) => (el.querySelector('.commit-graph-node-pill') ? i : -1))
      .filter((i) => i >= 0)

    expect(headGroupIndex).toBeGreaterThanOrEqual(0)
    expect(headGroupIndex).toBeGreaterThan(Math.max(...nodeGroupIndices))
  })

  it('renders both a branch pill and a HEAD pill for the same commit, at different rows', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const branchPill = container.querySelector('.commit-graph-branch-pill')!
    const headPill = container.querySelector('.commit-graph-head-pill')!
    expect(branchPill.getAttribute('y')).not.toBe(headPill.getAttribute('y'))
  })

  it('renders a HEAD pill that does not overlap a remote-tracking label stacked above it', () => {
    // Regression test: with main/HEAD/origin all synced on one commit (a
    // common state, e.g. right after a clean push or pull), the
    // remote-tracking label stacks directly above HEAD in the label order.
    // headPillY's fixed -22 offset was only tuned for clearance from the
    // row below (the branch/node pill) and left no room for a label
    // stacked above HEAD at the next index, whose baseline landed inside
    // the HEAD pill's own vertical span.
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
      remoteTrackingBranches: { 'origin/main': 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const headPill = container.querySelector('.commit-graph-head-pill')!
    const remoteLabel = container.querySelector(
      '.commit-graph-label-remote-tracking',
    )!
    const headTop = Number(headPill.getAttribute('y'))
    const remoteBaseline = Number(remoteLabel.getAttribute('y'))
    // Non-overlap requires clearance for the glyph's ascent above its
    // baseline, not just a baseline numerically less than the pill's top
    // edge — assert a real gap, not a razor-thin one.
    expect(remoteBaseline).toBeLessThanOrEqual(headTop - 2)
  })

  it('does not add a pill for a tag or remote-tracking label', () => {
    // No branches at all, so `.commit-graph-branch-pill` can only be
    // present if this rendering path incorrectly pills a tag/remote-tracking
    // label. HEAD is included (at the same commit) to confirm it still gets
    // its own pill independent of the other two label kinds staying plain.
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: {},
      head: { type: 'detached', commitId: 'a' },
      tags: { 'v1.0': 'a' },
      remoteTrackingBranches: { 'origin/main': 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(container.querySelector('.commit-graph-branch-pill')).toBeNull()
    expect(container.querySelector('.commit-graph-head-pill')).not.toBeNull()
    expect(container.querySelector('.commit-graph-label-tag')).not.toBeNull()
    expect(
      container.querySelector('.commit-graph-label-remote-tracking'),
    ).not.toBeNull()
  })

  it('pills only the bottom-most branch label when two branches share a commit', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a', develop: 'a' },
      head: { type: 'detached', commitId: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(
      container.querySelectorAll('.commit-graph-branch-pill'),
    ).toHaveLength(1)
    expect(
      container.querySelectorAll('.commit-graph-label-branch'),
    ).toHaveLength(2)
  })

  it('shows exactly the given horizontal window, with no pan margin', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
    })
    const horizontalWindow = { minX: 8, width: 272 }
    const viewBoxOf = (container: HTMLElement) =>
      container.querySelector('svg')!.getAttribute('viewBox')!.split(' ')

    const { container } = render(
      <CommitGraph repoState={repo} horizontalWindow={horizontalWindow} />,
    )
    expect(viewBoxOf(container).slice(0, 3)).toEqual(['8', '0', '272'])

    // Interactive graphs need their margin to pan into, so they ignore it.
    const interactive = render(
      <CommitGraph
        repoState={repo}
        horizontalWindow={horizontalWindow}
        interactive
      />,
    )
    expect(viewBoxOf(interactive.container)[1]).toBe('-60')
  })

  it('widens the viewBox leftward so a long branch name is not clipped off the left edge', () => {
    const shortRepo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'detached', commitId: 'a' },
    })
    const longRepo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { 'feature/a-genuinely-quite-long-branch-name-here': 'a' },
      head: { type: 'detached', commitId: 'a' },
    })

    const short = render(<CommitGraph repoState={shortRepo} />)
    const shortMinX = Number(
      short.container
        .querySelector('svg')!
        .getAttribute('viewBox')!
        .split(' ')[0],
    )
    short.unmount()

    const { container } = render(<CommitGraph repoState={longRepo} />)
    const svg = container.querySelector('svg')!
    const [minX] = svg.getAttribute('viewBox')!.split(' ').map(Number)
    const branchPill = container.querySelector('.commit-graph-branch-pill')!
    const branchLeft = Number(branchPill.getAttribute('x'))

    // A long label pushes minX further left than the fixed pan-margin
    // baseline every graph gets, and the label itself stays fully within
    // the (now-wider) viewBox rather than being clipped at its edge.
    expect(minX).toBeLessThan(shortMinX)
    expect(branchLeft).toBeGreaterThanOrEqual(minX)
  })

  it('gives every graph a fixed pan margin around its content, even with no long labels', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'detached', commitId: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const svg = container.querySelector('svg')!
    const [minX, minY] = svg.getAttribute('viewBox')!.split(' ').map(Number)
    // Content itself starts at x=0, y=0 in this simple case — the pan
    // margin should push the viewBox's visible window negative on both
    // axes, giving room to zoom/pan without hitting the content edge
    // immediately.
    expect(minX).toBeLessThan(0)
    expect(minY).toBeLessThan(0)
  })

  function repoWithOneCommit(): RepoState {
    return repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
    })
  }

  function repoWithManyCommits(count: number): RepoState {
    const commits: RepoState['commits'] = {}
    let parents: string[] = []
    for (let i = 0; i < count; i++) {
      const id = `c${i}`
      commits[id] = {
        id,
        parents,
        message: `commit ${i}`,
        timestamp: i,
        tree: {},
      }
      parents = [id]
    }
    return repoWith({ commits, branches: { main: `c${count - 1}` } })
  }

  it('renders no viewport wrapper or controls when interactive is omitted', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} />,
    )
    expect(container.querySelector('.commit-graph-viewport')).toBeNull()
    expect(container.querySelector('.commit-graph-controls')).toBeNull()
    expect(container.querySelector('.commit-graph-transform')).toBeNull()
  })

  it('renders no viewport wrapper or controls when interactive is explicitly false', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive={false} />,
    )
    expect(container.querySelector('.commit-graph-viewport')).toBeNull()
    expect(container.querySelector('.commit-graph-controls')).toBeNull()
    expect(container.querySelector('.commit-graph-transform')).toBeNull()
  })

  it('renders viewport and zoom/reset controls when interactive', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    expect(container.querySelector('.commit-graph-viewport')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Reset view' }),
    ).toBeInTheDocument()
  })

  it('auto-fits a tiny graph above MIN_SCALE, enabling zoom out at the default scale', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const { scale } = readTransform(container)
    // A 1-commit graph's content is far smaller than the padded viewport,
    // so it auto-fits to something above the 1x floor.
    expect(scale).toBeGreaterThan(MIN_SCALE)
    expect(scale).toBeLessThanOrEqual(MAX_SCALE)
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeEnabled()
    if (scale < MAX_SCALE) {
      expect(screen.getByRole('button', { name: 'Zoom in' })).toBeEnabled()
    } else {
      expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled()
    }
  })

  it('clicking zoom in updates the transform scale and enables zoom out', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const { scale: baseScale } = readTransform(container)
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    const g = container.querySelector('.commit-graph-transform')
    expect(g?.getAttribute('transform')).toBe(
      `translate(0,0) scale(${zoomIn(baseScale)})`,
    )
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeEnabled()
  })

  it('zoom in disables once scale reaches the maximum', async () => {
    const user = userEvent.setup()
    render(<CommitGraph repoState={repoWithOneCommit()} interactive />)
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    for (let i = 0; i < 8; i++) {
      await user.click(zoomIn)
    }
    expect(zoomIn).toBeDisabled()
  })

  it('reset restores the fit scale after zooming, not a fixed 1x', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const { scale: fitted } = readTransform(container)
    // Pin the "not a fixed 1x" claim from the design doc concretely: a
    // 1-commit graph's fit scale is not the old hardcoded default.
    expect(fitted).not.toBe(MIN_SCALE)

    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    await user.click(screen.getByRole('button', { name: 'Reset view' }))
    const g = container.querySelector('.commit-graph-transform')
    expect(g?.getAttribute('transform')).toBe(`translate(0,0) scale(${fitted})`)
  })

  it('drags the transform via pointer events once zoomed in, clamped to bounds', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const zoomInButton = screen.getByRole('button', { name: 'Zoom in' })
    for (let i = 0; i < 4; i++) {
      await user.click(zoomInButton)
    }
    const { scale } = readTransform(container)
    const { width, height } = readViewBoxSize(container)

    const viewport = container.querySelector('.commit-graph-viewport')!
    fireEvent.pointerDown(viewport, {
      pointerId: 1,
      clientX: 200,
      clientY: 200,
    })
    fireEvent.pointerMove(viewport, {
      pointerId: 1,
      clientX: 150,
      clientY: 220,
    })

    // jsdom doesn't implement getScreenCTM (returns null), so the
    // component's px->viewBox-unit ratio falls back to 1:1 — dx=-50,
    // dy=+20 map straight onto tx/ty before clamping.
    const expected = clampPan(-50, 20, scale, width, height)
    const g = container.querySelector('.commit-graph-transform')!
    expect(g.getAttribute('transform')).toBe(
      `translate(${expected.tx},${expected.ty}) scale(${scale})`,
    )
  })

  it('clamps a drag so content cannot be pulled fully out of view', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const zoomInButton = screen.getByRole('button', { name: 'Zoom in' })
    for (let i = 0; i < 4; i++) {
      await user.click(zoomInButton)
    }
    const { scale } = readTransform(container)
    const { width, height } = readViewBoxSize(container)

    const viewport = container.querySelector('.commit-graph-viewport')!
    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(viewport, {
      pointerId: 1,
      clientX: 5000,
      clientY: 5000,
    })

    const expected = clampPan(5000, 5000, scale, width, height)
    const g = container.querySelector('.commit-graph-transform')!
    expect(g.getAttribute('transform')).toBe(
      `translate(${expected.tx},${expected.ty}) scale(${scale})`,
    )
  })

  it('keeps the viewBox top-left anchored when zooming in on a graph with a long branch name', async () => {
    // Regression test: a long branch/HEAD name widens the viewBox
    // leftward (leftOverflow), making minX significantly more negative
    // than the fixed -PAN_MARGIN every graph already has. The transform
    // group's scale() was applied around the SVG's coordinate origin
    // (0,0), not around the viewBox's own corner (minX, minY) — so
    // zooming in pushed that far-negative-x content (the branch name)
    // proportionally further left, off the still-fixed viewBox window,
    // with no way to pan back to it (clampPan never allows tx > 0).
    const user = userEvent.setup()
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: {
        'a-very-long-branch-name-that-overflows-the-left-margin': 'a',
      },
      head: {
        type: 'branch',
        branchName: 'a-very-long-branch-name-that-overflows-the-left-margin',
      },
    })
    const { container } = render(<CommitGraph repoState={repo} interactive />)

    const svg = container.querySelector('svg')!
    const [minX, minY] = svg.getAttribute('viewBox')!.split(' ').map(Number)
    // Sanity-check this fixture actually exercises the bug's precondition
    // — a long enough label widens the viewBox well past the fixed
    // PAN_MARGIN (60) alone.
    expect(minX).toBeLessThan(-100)

    const zoomInButton = screen.getByRole('button', { name: 'Zoom in' })
    await user.click(zoomInButton)
    await user.click(zoomInButton)

    const { scale, tx, ty } = readTransform(container)
    const inner = container.querySelector('.commit-graph-transform')!
    const outer = inner.parentElement!
    const [outerTx, outerTy] = outer
      .getAttribute('transform')!
      .match(/translate\(([-\d.]+),([-\d.]+)\)/)!
      .slice(1)
      .map(Number)

    // The combined transform (outer static anchor, then inner pan/scale)
    // applied to the viewBox's own top-left corner (minX, minY) must map
    // back to (minX, minY) whenever the inner pan is still at rest — i.e.
    // zooming in alone must never push that corner (and the long branch
    // name pinned near it) out of the still-fixed viewBox window.
    expect(tx).toBe(0)
    expect(ty).toBe(0)
    expect(outerTx + scale * minX + tx).toBeCloseTo(minX, 5)
    expect(outerTy + scale * minY + ty).toBeCloseTo(minY, 5)
  })

  it('starts dragging only once the pointer has moved more than 4px', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const viewport = container.querySelector('.commit-graph-viewport')!

    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 97, clientY: 98 })
    expect(viewport).not.toHaveClass('commit-graph-viewport-dragging')
    expect(readTransform(container)).toMatchObject({ tx: 0, ty: 0 })

    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 90, clientY: 100 })
    expect(viewport).toHaveClass('commit-graph-viewport-dragging')

    fireEvent.pointerUp(viewport, { pointerId: 1, clientX: 90, clientY: 100 })
    expect(viewport).not.toHaveClass('commit-graph-viewport-dragging')
  })

  it('forgets a press that leaves the viewport before dragging starts', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const viewport = container.querySelector('.commit-graph-viewport')!

    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerLeave(viewport, { pointerId: 1 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 50, clientY: 50 })

    expect(viewport).not.toHaveClass('commit-graph-viewport-dragging')
  })

  describe('commit selection', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'first', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
      },
      branches: { main: 'b' },
    })

    it('reports the clicked commit and the pointer position', () => {
      const onCommitSelect = vi.fn()
      render(
        <CommitGraph repoState={repo} interactive onCommitSelect={onCommitSelect} />,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Show commit: first' }), {
        detail: 1,
        clientX: 30,
        clientY: 40,
      })

      expect(onCommitSelect).toHaveBeenCalledExactlyOnceWith('a', { x: 30, y: 40 })
    })

    it.each(['{Enter}', ' '])('selects the focused commit with "%s"', async (key) => {
      const user = userEvent.setup()
      const onCommitSelect = vi.fn()
      render(
        <CommitGraph repoState={repo} interactive onCommitSelect={onCommitSelect} />,
      )
      const node = screen.getByRole('button', { name: 'Show commit: second' })
      vi.spyOn(node.querySelector('circle')!, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(10, 20, 12, 12),
      )

      node.focus()
      await user.keyboard(key)

      expect(onCommitSelect).toHaveBeenCalledExactlyOnceWith('b', { x: 16, y: 26 })
    })

    it('exposes the graph as a group so its commit buttons are reachable', () => {
      render(<CommitGraph repoState={repo} interactive onCommitSelect={() => {}} />)
      expect(screen.getByRole('group', { name: 'Commit graph' })).toBeInTheDocument()
    })

    it.each([
      ['no callback', { interactive: true }],
      ['a non-interactive graph', { onCommitSelect: () => {} }],
    ])('stays a plain image with %s', (_label, props) => {
      render(<CommitGraph repoState={repo} {...props} />)
      expect(screen.getByRole('img', { name: 'Commit graph' })).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: /^Show commit/ }),
      ).not.toBeInTheDocument()
    })
  })

  describe('auto-fit zoom', () => {
    it('fits a large graph close to MIN_SCALE, same as a static graph today', () => {
      const { container } = render(
        <CommitGraph repoState={repoWithManyCommits(60)} interactive />,
      )
      const { scale } = readTransform(container)
      expect(scale).toBeGreaterThanOrEqual(MIN_SCALE)
      // "Close to" rather than exact — the fit ratio approaches but never
      // reaches MIN_SCALE for finite content, since the padded viewport is
      // always somewhat larger than the content it wraps. 60 commits in a
      // single lane is comfortably past the point where that gap rounds
      // down to well under half a zoom step (0.25).
      expect(scale).toBeLessThan(1.1)
    })

    it('the fit scale keeps content within the single-PAN_MARGIN visible window (no doubled-margin overflow)', () => {
      // Regression guard for the "fitScale double-counts PAN_MARGIN" bug:
      // the fit scale must be computed against a fit target of
      // contentWidth/contentHeight + a single PAN_MARGIN, not the fully
      // padded (content + 2*PAN_MARGIN) viewBox width/height — otherwise
      // the content's far edge lands outside the visible viewBox at the
      // default "fit" view.
      //
      // A one-commit repo with a short branch name has no left-overflow
      // (contentMinX === 0), so the viewBox's minX is exactly -PAN_MARGIN
      // and its width is exactly contentWidth + 2*PAN_MARGIN — letting
      // PAN_MARGIN and contentWidth/contentHeight both be recovered
      // arithmetically from the rendered viewBox alone, without needing to
      // import CommitGraph's internal (unexported) constants.
      const PAN_MARGIN = 60 // matches CommitGraph.tsx's own PAN_MARGIN constant
      const { container } = render(
        <CommitGraph repoState={repoWithOneCommit()} interactive />,
      )
      const { scale, tx, ty } = readTransform(container)
      const { width, height } = readViewBoxSize(container)
      expect(tx).toBe(0)
      expect(ty).toBe(0)

      const contentWidth = width - PAN_MARGIN * 2
      const contentHeight = height - PAN_MARGIN * 2

      // Content's own coordinate origin sits at (0, 0) in this no-overflow
      // case, so translate(0,0) scale(scale) maps its right/bottom edge to
      // exactly contentWidth*scale / contentHeight*scale. That must not
      // exceed contentDim + PAN_MARGIN — the single margin of slack the
      // visible window (minX = -PAN_MARGIN) actually provides beyond the
      // content's own origin.
      expect(scale * contentWidth).toBeLessThanOrEqual(
        contentWidth + PAN_MARGIN + 1e-9,
      )
      expect(scale * contentHeight).toBeLessThanOrEqual(
        contentHeight + PAN_MARGIN + 1e-9,
      )
    })

    it('re-fits and resets pan when the graph shape changes', async () => {
      const user = userEvent.setup()
      const { container, rerender } = render(
        <CommitGraph repoState={repoWithOneCommit()} interactive />,
      )
      const zoomInButton = screen.getByRole('button', { name: 'Zoom in' })
      await user.click(zoomInButton)
      const viewport = container.querySelector('.commit-graph-viewport')!
      fireEvent.pointerDown(viewport, {
        pointerId: 1,
        clientX: 100,
        clientY: 100,
      })
      fireEvent.pointerMove(viewport, {
        pointerId: 1,
        clientX: 50,
        clientY: 50,
      })
      const beforeReshape = readTransform(container)
      expect(beforeReshape.tx !== 0 || beforeReshape.ty !== 0).toBe(true)

      const twoCommitRepo = repoWith({
        commits: {
          a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
          b: {
            id: 'b',
            parents: ['a'],
            message: 'second',
            timestamp: 2,
            tree: {},
          },
        },
        branches: { main: 'b' },
      })
      rerender(<CommitGraph repoState={twoCommitRepo} interactive />)

      const afterReshape = readTransform(container)
      expect(afterReshape.tx).toBe(0)
      expect(afterReshape.ty).toBe(0)

      const { container: freshContainer } = render(
        <CommitGraph repoState={twoCommitRepo} interactive />,
      )
      const freshFit = readTransform(freshContainer)
      expect(afterReshape.scale).toBe(freshFit.scale)
    })

    it('does not reset pan/zoom for a repoState change that does not affect graph shape', async () => {
      const user = userEvent.setup()
      const repo = repoWithOneCommit()
      const { container, rerender } = render(
        <CommitGraph repoState={repo} interactive />,
      )
      const zoomInButton = screen.getByRole('button', { name: 'Zoom in' })
      await user.click(zoomInButton)
      const viewport = container.querySelector('.commit-graph-viewport')!
      fireEvent.pointerDown(viewport, {
        pointerId: 1,
        clientX: 100,
        clientY: 100,
      })
      fireEvent.pointerMove(viewport, {
        pointerId: 1,
        clientX: 50,
        clientY: 50,
      })
      const beforeEdit = readTransform(container)
      expect(beforeEdit.tx !== 0 || beforeEdit.ty !== 0).toBe(true)

      const editedRepo: RepoState = {
        ...repo,
        workingDirectory: { ...repo.workingDirectory, 'notes.txt': 'edited' },
      }
      rerender(<CommitGraph repoState={editedRepo} interactive />)

      const afterEdit = readTransform(container)
      expect(afterEdit).toEqual(beforeEdit)
    })

    it('re-fits when a ref label is added without any node/lane/row count change', () => {
      // Regression guard for the "graphShapeKey misses ref-only layout
      // changes" bug: a second branch pointing at the same already-laned
      // tip adds a stacked ref label (growing topLabelCount -> topOffset ->
      // contentHeight) without changing node count, lane count, or row
      // count — the old counts-based graphShapeKey would not detect this,
      // so no re-fit would fire and the view would stay at the
      // single-branch fit scale even though the content's own geometry
      // grew taller.
      const repo = repoWith({
        commits: {
          a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        },
        branches: { main: 'a' },
      })
      // Same commit, same lane, same row — but a second branch ref now
      // points at the same tip, adding a third stacked ref label (branch
      // main, branch feature, HEAD) at that commit where there were only
      // two before (branch main, HEAD). That grows topLabelCount ->
      // topOffset -> contentHeight without moving node count, lane count,
      // or row count at all — exactly the case the OLD
      // `${nodes.length}-${laneCount}-${rowCount}` key could not
      // distinguish (it produces an identical key for both repos below).
      const relabeled = repoWith({
        commits: repo.commits,
        branches: { main: 'a', feature: 'a' },
      })

      const { container, rerender } = render(
        <CommitGraph repoState={repo} interactive />,
      )
      const zoomInButton = screen.getByRole('button', { name: 'Zoom in' })
      fireEvent.click(zoomInButton)
      const viewport = container.querySelector('.commit-graph-viewport')!
      fireEvent.pointerDown(viewport, {
        pointerId: 1,
        clientX: 100,
        clientY: 100,
      })
      fireEvent.pointerMove(viewport, {
        pointerId: 1,
        clientX: 50,
        clientY: 50,
      })
      const beforeRelabel = readTransform(container)
      expect(beforeRelabel.tx !== 0 || beforeRelabel.ty !== 0).toBe(true)

      rerender(<CommitGraph repoState={relabeled} interactive />)

      // A re-fit fired (pan reset to origin) purely because of the added
      // ref label — with the old counts-based key, this rerender would
      // have been a no-op (same node/lane/row counts) and the manual
      // pan/zoom from above would have survived untouched.
      const afterRelabel = readTransform(container)
      expect(afterRelabel.tx).toBe(0)
      expect(afterRelabel.ty).toBe(0)

      // Confirm the resulting scale matches what a graph freshly mounted
      // with the relabeled repo would fit to — i.e. the re-fit computed
      // the *correct* new geometry, not just any reset.
      const { container: freshContainer } = render(
        <CommitGraph repoState={relabeled} interactive />,
      )
      const freshFit = readTransform(freshContainer)
      expect(afterRelabel.scale).toBe(freshFit.scale)
    })
  })
})
