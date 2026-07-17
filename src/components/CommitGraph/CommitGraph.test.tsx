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
})
