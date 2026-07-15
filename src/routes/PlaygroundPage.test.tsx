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
})
