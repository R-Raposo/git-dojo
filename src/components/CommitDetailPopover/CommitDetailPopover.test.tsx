import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Commit } from '../../git-engine'
import CommitDetailPopover from './CommitDetailPopover'

function commitOf(id: string, message: string, parents: string[] = []): Commit {
  return { id, message, parents, timestamp: 1, tree: {} }
}

const first = commitOf('hash-1', 'Open the cafe')
const second = commitOf('hash-2', 'Add specials', ['hash-1'])

function renderPopover(
  overrides: Partial<ComponentProps<typeof CommitDetailPopover>> = {},
) {
  const onClose = vi.fn()
  render(
    <CommitDetailPopover
      isOpen
      anchor={{ x: 10, y: 10 }}
      onClose={onClose}
      commit={second}
      changes={[{ path: 'specials.txt', status: 'added' }]}
      parents={[first]}
      refs={[]}
      {...overrides}
    />,
  )
  return { onClose }
}

function detailsElement(): HTMLDetailsElement {
  return screen.getByText('Details').closest('details')!
}

describe('CommitDetailPopover', () => {
  it('is a dialog named after the commit message, and takes focus', () => {
    renderPopover()
    expect(screen.getByRole('dialog', { name: 'Add specials' })).toHaveFocus()
  })

  it('is hidden when closed', () => {
    renderPopover({ isOpen: false })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the labelled message, full hash and changed files', () => {
    renderPopover({
      changes: [
        { path: 'menu.txt', status: 'modified' },
        { path: 'old.txt', status: 'deleted' },
        { path: 'specials.txt', status: 'added' },
      ],
    })

    expect(screen.getByText('Commit message')).toBeVisible()
    expect(screen.getByText('Commit hash')).toBeVisible()
    expect(screen.getByText('hash-2')).toBeVisible()
    const files = screen.getByRole('list', { name: 'Changed files' })
    expect(
      within(files)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['menu.txtModified', 'old.txtDeleted', 'specials.txtAdded'])
  })

  it('says so when no files changed', () => {
    renderPopover({ changes: [] })
    expect(screen.getByText('No files changed.')).toBeInTheDocument()
  })

  it('starts with the details collapsed', () => {
    renderPopover()
    expect(detailsElement().open).toBe(false)
  })

  it('lists the parent commit and refs in the details', () => {
    renderPopover({
      refs: [
        { text: 'main', commitId: 'hash-2', kind: 'branch', lane: 0 },
        { text: 'HEAD', commitId: 'hash-2', kind: 'head', lane: 0 },
        {
          text: 'origin/main',
          commitId: 'hash-2',
          kind: 'remote-tracking',
          lane: 0,
        },
        { text: 'v1', commitId: 'hash-2', kind: 'tag', lane: 0 },
      ],
    })

    const details = detailsElement()
    expect(details).toHaveTextContent('Parent commit')
    expect(details).toHaveTextContent('Open the cafe')
    expect(details).toHaveTextContent('Hash hash-1')
    expect(details).toHaveTextContent('mainBranch')
    expect(details).toHaveTextContent('HEADYour current position')
    expect(details).toHaveTextContent('origin/mainRemote branch')
    expect(details).toHaveTextContent('v1Tag')
  })

  it('explains a first commit and a commit nothing points at', () => {
    renderPopover({ commit: first, parents: [], refs: [] })
    expect(detailsElement()).toHaveTextContent(
      'None. This is the first commit.',
    )
    expect(detailsElement()).toHaveTextContent(
      'No branches or tags point here.',
    )
  })

  it('says which parent a merge commit is compared with', () => {
    const side = commitOf('hash-3', 'Side work')
    renderPopover({
      commit: commitOf('hash-4', 'Merge side', ['hash-2', 'hash-3']),
      parents: [second, side],
    })
    expect(
      screen.getByText('Compared with the first parent, Add specials.'),
    ).toBeInTheDocument()
    expect(detailsElement()).toHaveTextContent('Parent commits')
    expect(detailsElement()).toHaveTextContent('Side work')
  })

  it('closes from the close button', async () => {
    const user = userEvent.setup()
    const { onClose } = renderPopover()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('reports a close made by the browser', () => {
    const { onClose } = renderPopover()
    screen.getByRole('dialog').togglePopover(false)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes when the window is resized or the page scrolls', () => {
    const { onClose } = renderPopover()
    fireEvent(window, new Event('resize'))
    fireEvent(window, new Event('scroll'))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('copies the full hash, then clears the confirmation', async () => {
    const user = userEvent.setup()
    renderPopover()

    await user.click(screen.getByRole('button', { name: 'Copy commit hash' }))

    expect(await navigator.clipboard.readText()).toBe('hash-2')
    expect(screen.getByRole('status')).toHaveTextContent('Copied')
    await waitFor(
      () => expect(screen.getByRole('status')).toBeEmptyDOMElement(),
      { timeout: 3000 },
    )
  })

  it('explains what to do when copying fails', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new Error('denied'),
    )
    renderPopover()

    await user.click(screen.getByRole('button', { name: 'Copy commit hash' }))

    expect(await screen.findByText(/^Couldn't copy/)).toHaveTextContent(
      "Couldn't copy. Select the hash to copy it.",
    )
  })
})
