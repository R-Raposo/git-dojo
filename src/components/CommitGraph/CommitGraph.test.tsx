import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

    const pills = Array.from(container.querySelectorAll('.commit-graph-node-pill'))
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

    expect(container.querySelector('circle.commit-graph-node-merge')).not.toBeNull()
    expect(container.querySelectorAll('.commit-graph-node-pill')).toHaveLength(4)
  })

  function repoWithOneCommit(): RepoState {
    return repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
    })
  }

  it('renders no viewport wrapper or controls when interactive is omitted', () => {
    const { container } = render(<CommitGraph repoState={repoWithOneCommit()} />)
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
    expect(screen.getByRole('button', { name: 'Reset view' })).toBeInTheDocument()
  })

  it('zoom out is disabled and zoom in is enabled at the default scale', () => {
    render(<CommitGraph repoState={repoWithOneCommit()} interactive />)
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeEnabled()
  })

  it('clicking zoom in updates the transform scale and enables zoom out', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    const g = container.querySelector('.commit-graph-transform')
    expect(g?.getAttribute('transform')).toBe('translate(0,0) scale(1.25)')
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

  it('reset restores the default scale after zooming', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    await user.click(screen.getByRole('button', { name: 'Reset view' }))
    const g = container.querySelector('.commit-graph-transform')
    expect(g?.getAttribute('transform')).toBe('translate(0,0) scale(1)')
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
  })

  it('drags the transform via pointer events once zoomed in, clamped to bounds', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    // 4 clicks: 1 -> 1.25 -> 1.5 -> 1.75 -> 2
    for (let i = 0; i < 4; i++) {
      await user.click(zoomIn)
    }

    const viewport = container.querySelector('.commit-graph-viewport')!
    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 200, clientY: 200 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 150, clientY: 220 })

    const g = container.querySelector('.commit-graph-transform')!
    // jsdom doesn't implement getScreenCTM (returns null), so the
    // component's px->viewBox-unit ratio falls back to 1:1 — dx=-50,
    // dy=+20 map straight onto tx/ty before clamping. clampPan forces
    // both tx and ty <= 0 (content's top-left is already flush with the
    // viewport at rest), so the downward (+20) component of the drag is
    // clamped back to 0 while the leftward (-50) component is within
    // bounds and applies as-is.
    expect(g.getAttribute('transform')).toBe('translate(-50,0) scale(2)')
  })

  it('clamps a drag so content cannot be pulled fully out of view', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    for (let i = 0; i < 4; i++) {
      await user.click(zoomIn)
    }

    const viewport = container.querySelector('.commit-graph-viewport')!
    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 5000, clientY: 5000 })

    const g = container.querySelector('.commit-graph-transform')!
    expect(g.getAttribute('transform')).toBe('translate(0,0) scale(2)')
  })

  it('toggles the dragging class between pointerdown and pointerup', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    await user.click(zoomIn)

    const viewport = container.querySelector('.commit-graph-viewport')!
    expect(viewport.className).not.toContain('commit-graph-viewport-dragging')

    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 0, clientY: 0 })
    expect(viewport.className).toContain('commit-graph-viewport-dragging')

    fireEvent.pointerUp(viewport, { pointerId: 1, clientX: 0, clientY: 0 })
    expect(viewport.className).not.toContain('commit-graph-viewport-dragging')
  })
})
