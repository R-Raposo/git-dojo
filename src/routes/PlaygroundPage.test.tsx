import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import PlaygroundPage from './PlaygroundPage'

describe('PlaygroundPage', () => {
  it('renders the Terminal input and a state-inspector panel showing the empty repo', () => {
    render(<PlaygroundPage />)

    expect(screen.getByLabelText(/git command input/i)).toBeInTheDocument()
    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.head).toEqual({ type: 'branch', branchName: 'main' })
    expect(parsed.commits).toEqual({})
  })

  it('shows the commit graph empty state before any commit exists', () => {
    render(<PlaygroundPage />)

    expect(screen.getByText('No commits yet.')).toBeInTheDocument()
  })

  it('renders a commit graph node after a commit is made', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.type(screen.getByLabelText(/file path/i), 'readme.md')
    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    expect(
      screen.getByRole('img', { name: 'Commit graph' }),
    ).toBeInTheDocument()
    expect(screen.getByText('add readme')).toBeInTheDocument()
  })

  it('updates the state-inspector panel when a command changes the repo state', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    // -b picks a non-default branch name so the resulting head is
    // observably different from the initial empty-repo state.
    await user.type(input, 'git init -b trunk{Enter}')

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })

  it('resets the state-inspector panel to the empty repo when Reset is clicked', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init -b trunk{Enter}')

    const panelBeforeReset = screen.getByTestId('repo-state-panel')
    expect(JSON.parse(panelBeforeReset.textContent ?? '').head).toEqual({
      type: 'branch',
      branchName: 'trunk',
    })

    await user.click(screen.getByRole('button', { name: /reset/i }))

    const panelAfterReset = screen.getByTestId('repo-state-panel')
    expect(JSON.parse(panelAfterReset.textContent ?? '').head).toEqual({
      type: 'branch',
      branchName: 'main',
    })
  })

  it('clears the Terminal scrollback when Reset is clicked', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init -b trunk{Enter}')
    expect(screen.getByText('git init -b trunk')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.queryByText('git init -b trunk')).not.toBeInTheDocument()
  })

  it('writing a file updates the working directory in the state panel', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.type(screen.getByLabelText(/file path/i), 'readme.md')
    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.workingDirectory).toEqual({ 'readme.md': 'hello world' })
  })

  it('supports the full add/commit flow using a written file', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.type(screen.getByLabelText(/file path/i), 'readme.md')
    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    const commitIds = Object.keys(parsed.commits)
    expect(commitIds).toHaveLength(1)
    expect(parsed.commits[commitIds[0]]).toMatchObject({
      message: 'add readme',
      tree: { 'readme.md': 'hello world' },
    })
  })

  it('shows a modified file in git diff after editing a written, staged file', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const pathInput = screen.getByLabelText(/file path/i)
    const contentInput = screen.getByLabelText(/file content/i)
    const writeButton = screen.getByRole('button', { name: /write file/i })

    await user.type(pathInput, 'readme.md')
    await user.type(contentInput, 'hello world')
    await user.click(writeButton)

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')

    // Re-writing the same path after staging changes workingDirectory
    // without touching stagingArea, giving git diff something to report.
    await user.type(pathInput, 'readme.md')
    await user.type(contentInput, 'updated content')
    await user.click(writeButton)

    await user.type(commandInput, 'git diff{Enter}')

    expect(screen.getByText('modified: readme.md')).toBeInTheDocument()

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.workingDirectory).toEqual({ 'readme.md': 'updated content' })
    expect(parsed.stagingArea).toEqual({ 'readme.md': 'hello world' })
  })

  it('resetting clears the working directory along with the rest of the repo state', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.type(screen.getByLabelText(/file path/i), 'readme.md')
    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    await user.click(screen.getByRole('button', { name: /reset/i }))

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.workingDirectory).toEqual({})
  })

  it('does not duplicate the WorkingDirectoryEditor or Terminal when Reset is clicked repeatedly', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.click(screen.getByRole('button', { name: /reset/i }))
    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.getAllByLabelText(/file path/i)).toHaveLength(1)
    expect(screen.getAllByLabelText(/file content/i)).toHaveLength(1)
    expect(screen.getAllByLabelText(/git command input/i)).toHaveLength(1)
  })
})
