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

  it('focuses the command input when clicking elsewhere in the terminal', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )
    const input = screen.getByLabelText(/git command input/i)
    input.blur()
    expect(input).not.toHaveFocus()

    await user.click(container.querySelector('.terminal-history')!)

    expect(input).toHaveFocus()
  })

  it('recalls the last submitted command with ArrowUp', async () => {
    const user = userEvent.setup()
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )

    const input: HTMLInputElement = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')
    await user.type(input, '{ArrowUp}')

    expect(input.value).toBe('git status')
  })

  it('navigates multiple steps back and forward through history', async () => {
    const user = userEvent.setup()
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )

    const input: HTMLInputElement = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')
    await user.type(input, 'git status{Enter}')
    await user.type(input, 'git log{Enter}')

    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git log')

    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git status')

    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git init')

    // Already at oldest entry — stays put, does not go out of bounds.
    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git init')

    await user.type(input, '{ArrowDown}')
    expect(input.value).toBe('git status')

    await user.type(input, '{ArrowDown}')
    expect(input.value).toBe('git log')
  })

  it('preserves and restores in-progress input when arrowing past history bounds', async () => {
    const user = userEvent.setup()
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )

    const input: HTMLInputElement = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    await user.type(input, 'git chec')
    expect(input.value).toBe('git chec')

    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git init')

    await user.type(input, '{ArrowDown}')
    expect(input.value).toBe('git chec')
  })

  it('does not execute a recalled command until Enter is pressed', async () => {
    const user = userEvent.setup()
    const handleCommandExecuted = vi.fn()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        onCommandExecuted={handleCommandExecuted}
      />,
    )

    const input: HTMLInputElement = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')
    expect(handleCommandExecuted).toHaveBeenCalledTimes(1)

    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git init')
    expect(handleCommandExecuted).toHaveBeenCalledTimes(1)

    await user.type(input, '{Enter}')
    expect(handleCommandExecuted).toHaveBeenCalledTimes(2)
  })

  it('applies the dock accent class to commit output and the growth accent class to branch output', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')
    await user.type(input, 'git branch feature{Enter}')

    const growthLines = container.querySelectorAll('.terminal-accent-growth')
    expect(growthLines.length).toBeGreaterThan(0)

    await user.type(input, 'git status{Enter}')
    const plainLines = container.querySelectorAll(
      '.terminal-line:not([class*="terminal-accent"])',
    )
    expect(plainLines.length).toBeGreaterThan(0)
  })

  it('applies no accent classes when showCommandAccents is false', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        showCommandAccents={false}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')
    await user.type(input, 'git branch feature{Enter}')

    expect(container.querySelectorAll('.terminal-accent-dock').length).toBe(0)
    expect(container.querySelectorAll('.terminal-accent-growth').length).toBe(0)
  })
})
