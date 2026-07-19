import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Terminal from './Terminal'
import { createEmptyRepo } from '../../git-engine'

describe('Terminal', () => {
  it('renders a labeled command input', () => {
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )
    expect(screen.getByLabelText(/git command input/i)).toBeInTheDocument()
  })

  it('echoes a typed command into history and shows its output', async () => {
    const user = userEvent.setup()
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(screen.getByText('git status')).toBeInTheDocument()
    expect(
      screen.getByText('nothing to commit, working tree clean'),
    ).toBeInTheDocument()
  })

  it('clears the input after submitting', async () => {
    const user = userEvent.setup()
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )

    const input: HTMLInputElement = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(input.value).toBe('')
  })

  it('calls onRepoStateChange with the updated repo state after a state-changing command', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={handleChange}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    expect(handleChange).toHaveBeenCalledTimes(1)
    expect(handleChange.mock.calls[0][0].head).toEqual({
      type: 'branch',
      branchName: 'main',
    })
  })

  it('shows a helpful error for invalid input and does not call onRepoStateChange', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={handleChange}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git rebase{Enter}')

    expect(
      screen.getByText('Unknown git command "rebase".'),
    ).toBeInTheDocument()
    expect(handleChange).not.toHaveBeenCalled()
  })

  it('never crashes on garbage input', async () => {
    const user = userEvent.setup()
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, '!!! not a command at all{Enter}')

    expect(screen.getByLabelText(/git command input/i)).toBeInTheDocument()
  })

  it('respects a restricted supportedCommands allow-list', async () => {
    const user = userEvent.setup()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        supportedCommands={new Set(['init'])}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(
      screen.getByText('"git status" isn\'t unlocked yet.'),
    ).toBeInTheDocument()
  })

  it('calls onCommandExecuted with the parsed command and result after a successful command', async () => {
    const user = userEvent.setup()
    const handleCommandExecuted = vi.fn()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        onCommandExecuted={handleCommandExecuted}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    expect(handleCommandExecuted).toHaveBeenCalledTimes(1)
    expect(handleCommandExecuted.mock.calls[0][0]).toEqual({ type: 'init' })
    expect(handleCommandExecuted.mock.calls[0][1].repoState.head).toEqual({
      type: 'branch',
      branchName: 'main',
    })
  })

  it('calls onCommandExecuted even for a read-only command that does not change repoState', async () => {
    const user = userEvent.setup()
    const handleCommandExecuted = vi.fn()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        onCommandExecuted={handleCommandExecuted}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(handleCommandExecuted).toHaveBeenCalledTimes(1)
    expect(handleCommandExecuted.mock.calls[0][0]).toEqual({ type: 'status' })
  })

  it('does not call onCommandExecuted for invalid input', async () => {
    const user = userEvent.setup()
    const handleCommandExecuted = vi.fn()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        onCommandExecuted={handleCommandExecuted}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git rebase{Enter}')

    expect(handleCommandExecuted).not.toHaveBeenCalled()
  })

  it('focuses the command input automatically on mount', () => {
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )
    expect(screen.getByLabelText(/git command input/i)).toHaveFocus()
  })
})
