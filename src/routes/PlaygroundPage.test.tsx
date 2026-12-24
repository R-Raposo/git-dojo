import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PlaygroundPage from './PlaygroundPage'

function stubMobileViewport() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: true,
      media: '',
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  )
}

async function writeFileViaExplorer(
  user: ReturnType<typeof userEvent.setup>,
  path: string,
  content: string,
) {
  await user.click(screen.getByRole('button', { name: '+ File' }))
  await user.type(screen.getByLabelText(/new file name/i), `${path}{Enter}`)
  await user.click(screen.getByRole('button', { name: path }))
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  const editor = screen.getByLabelText(`Editing ${path}`)
  await user.type(editor, content)
  await user.click(screen.getByRole('button', { name: 'Save' }))
}

describe('PlaygroundPage', () => {
  it('renders the Terminal input and File Explorer for an empty repo', () => {
    render(<PlaygroundPage />)

    expect(screen.getByLabelText(/git command input/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ File' })).toBeInTheDocument()
  })

  it('shows the commit graph empty state before any commit exists', () => {
    render(<PlaygroundPage />)

    expect(screen.getByText('No commits yet.')).toBeInTheDocument()
  })

  it('renders a commit graph node after a commit is made', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    expect(
      screen.getByRole('group', { name: 'Commit graph' }),
    ).toBeInTheDocument()
    expect(screen.getByText('add readme')).toBeInTheDocument()
  })

  it('reflects a repo state change from a command in the commit graph', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    // -b picks a non-default branch name so the resulting head is
    // observably different from the initial empty-repo state.
    await user.type(commandInput, 'git init -b trunk{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    expect(screen.getByText('trunk')).toBeInTheDocument()
  })

  it('resets the repo to a fresh empty state when Reset is clicked', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init -b trunk{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')
    expect(screen.getByText('trunk')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^reset$/i }))

    expect(screen.queryByText('trunk')).not.toBeInTheDocument()
    expect(screen.getByText('No commits yet.')).toBeInTheDocument()
  })

  it('blocks commands before git init and unblocks them after', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git status{Enter}')
    expect(
      screen.getByText('error: not a git repository — run git init first'),
    ).toBeInTheDocument()

    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git status{Enter}')
    expect(screen.getByText('nothing to commit, working tree clean')).toBeInTheDocument()
  })

  it('clears the Terminal scrollback when Reset is clicked', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init -b trunk{Enter}')
    expect(screen.getByText('git init -b trunk')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^reset$/i }))

    expect(screen.queryByText('git init -b trunk')).not.toBeInTheDocument()
  })

  it('shows a written file in the FileExplorer', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    expect(screen.getByRole('button', { name: 'readme.md' })).toBeInTheDocument()
  })

  it('supports the full add/commit flow using a written file', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')
    await user.type(commandInput, 'git log{Enter}')

    expect(screen.getByText(/^commit /)).toBeInTheDocument()
    expect(screen.getAllByText('add readme').length).toBeGreaterThan(0)
  })

  it('shows a modified file in git diff after editing a written, staged file', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')

    // Re-opening the same file's editor after staging changes workingDirectory
    // without touching stagingArea, giving git diff something to report.
    await user.click(screen.getByRole('button', { name: 'readme.md' }))
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const editor = screen.getByLabelText('Editing readme.md')
    await user.clear(editor)
    await user.type(editor, 'updated content')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await user.type(commandInput, 'git diff{Enter}')

    expect(screen.getByText('modified: readme.md')).toBeInTheDocument()
  })

  it('resetting clears the working directory along with the rest of the repo state', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')
    expect(screen.getByRole('button', { name: 'readme.md' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^reset$/i }))

    expect(
      screen.queryByRole('button', { name: 'readme.md' }),
    ).not.toBeInTheDocument()
  })

  it('does not duplicate the FileExplorer or Terminal when Reset is clicked repeatedly', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.click(screen.getByRole('button', { name: /^reset$/i }))
    await user.click(screen.getByRole('button', { name: /^reset$/i }))

    expect(screen.getAllByRole('button', { name: '+ File' })).toHaveLength(1)
    expect(screen.getAllByLabelText(/git command input/i)).toHaveLength(1)
  })
})

describe('PlaygroundPage command reference', () => {
  it('starts closed, then lists commands from every unit when opened', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const button = screen.getByRole('button', { name: 'Show commands' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('git cherry-pick <commit>')).not.toBeVisible()

    await user.click(button)

    expect(screen.getByRole('button', { name: 'Hide commands' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByRole('heading', { name: 'Saving Your Work' })).toBeVisible()
    expect(screen.getByText('git init')).toBeVisible()
    expect(screen.getByText('git cherry-pick <commit>')).not.toBeVisible()

    await user.click(screen.getByRole('heading', { name: 'Rewriting History' }))
    expect(screen.getByText('git cherry-pick <commit>')).toBeVisible()
  })

  it('keeps terminal history when opened and closed, and stays open on Reset', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.type(screen.getByLabelText(/git command input/i), 'git nope{Enter}')
    await user.click(screen.getByRole('button', { name: 'Show commands' }))
    expect(screen.getByText('git nope')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Hide commands' }))
    expect(screen.getByText('git nope')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show commands' }))
    await user.click(screen.getByRole('button', { name: /^reset$/i }))
    expect(screen.getByRole('button', { name: 'Hide commands' })).toBeInTheDocument()
  })
})

describe('PlaygroundPage mobile layout', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders a Workspace/Graph tab switcher instead of the resizable desktop layout', () => {
    stubMobileViewport()
    render(<PlaygroundPage />)

    expect(screen.getByRole('tab', { name: 'Workspace' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Graph' })).toBeInTheDocument()
    expect(screen.queryByTestId('resizable-panels-column')).not.toBeInTheDocument()
  })

  it('offers the command reference as its own tab instead of a button', async () => {
    stubMobileViewport()
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    expect(screen.queryByRole('button', { name: 'Show commands' })).not.toBeInTheDocument()
    expect(screen.getByText('git init')).not.toBeVisible()

    await user.click(screen.getByRole('tab', { name: 'Commands' }))
    expect(screen.getByText('git init')).toBeVisible()
  })

  it('shows the Workspace tab by default, with the Terminal input visible', () => {
    stubMobileViewport()
    render(<PlaygroundPage />)

    expect(screen.getByLabelText(/git command input/i)).toBeVisible()
  })

  it('still supports the init/add/commit flow via the Terminal on the Workspace tab', async () => {
    stubMobileViewport()
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    await user.click(screen.getByRole('tab', { name: 'Graph' }))
    expect(screen.getByText('add readme')).toBeInTheDocument()
  })
})
