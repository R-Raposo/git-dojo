import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import InspectableCommitGraph from './InspectableCommitGraph'

const repo: RepoState = {
  ...createEmptyRepo(),
  commits: {
    c1: {
      id: 'c1',
      parents: [],
      message: 'Open the cafe',
      timestamp: 1,
      tree: { 'menu.txt': 'v1' },
    },
    c2: {
      id: 'c2',
      parents: ['c1'],
      message: 'Update menu',
      timestamp: 2,
      tree: { 'menu.txt': 'v2' },
    },
  },
  branches: { main: 'c2' },
}

const commitButton = (message: string) =>
  screen.getByRole('button', { name: `Show commit: ${message}` })

function detailsElement(): HTMLDetailsElement {
  return screen.getByText('Details').closest('details')!
}

describe('InspectableCommitGraph', () => {
  it('shows nothing until a commit is selected', () => {
    render(<InspectableCommitGraph repoState={repo} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the selected commit with its changes, parent and refs', async () => {
    const user = userEvent.setup()
    render(<InspectableCommitGraph repoState={repo} />)

    await user.click(commitButton('Update menu'))

    const dialog = screen.getByRole('dialog', { name: 'Update menu' })
    expect(dialog).toHaveTextContent('menu.txtModified')
    expect(dialog).toHaveTextContent('Hash c1')
    expect(dialog).toHaveTextContent('mainBranch')
  })

  it('replaces the open commit when another is selected', async () => {
    const user = userEvent.setup()
    render(<InspectableCommitGraph repoState={repo} />)

    await user.click(commitButton('Update menu'))
    await user.click(commitButton('Open the cafe'))

    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(
      screen.getByRole('dialog', { name: 'Open the cafe' }),
    ).toBeInTheDocument()
  })

  it('closes when the open commit is clicked again, then reopens', async () => {
    const user = userEvent.setup()
    render(<InspectableCommitGraph repoState={repo} />)

    await user.click(commitButton('Update menu'))
    await user.click(commitButton('Update menu'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(commitButton('Update menu'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('collapses the details again on reopening', async () => {
    const user = userEvent.setup()
    render(<InspectableCommitGraph repoState={repo} />)

    await user.click(commitButton('Update menu'))
    detailsElement().open = true
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await user.click(commitButton('Update menu'))

    expect(detailsElement().open).toBe(false)
  })

  it('drops the popover when its commit no longer exists', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<InspectableCommitGraph repoState={repo} />)
    await user.click(commitButton('Update menu'))

    rerender(<InspectableCommitGraph repoState={createEmptyRepo()} />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
