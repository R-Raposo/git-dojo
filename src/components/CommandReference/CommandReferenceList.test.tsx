import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import CommandReferenceList from './CommandReferenceList'

const groups = [
  {
    id: 'a',
    heading: 'First',
    entries: [{ syntax: 'git init', summary: 'Start.' }],
  },
  {
    id: 'b',
    heading: 'Second',
    entries: [
      { syntax: 'git add .', summary: 'Stage it, then `git commit`.' },
      { syntax: 'git status', summary: 'Look around.' },
    ],
  },
]

describe('CommandReferenceList', () => {
  it('opens exactly the configured sections, with every heading visible', () => {
    render(<CommandReferenceList groups={groups} openSections={['b']} />)

    expect(screen.getByText('git init')).not.toBeVisible()
    expect(screen.getByText('git add .')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'First' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Second' })).toBeVisible()
  })

  it('toggles sections independently, and a re-render does not undo it', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <CommandReferenceList groups={groups} openSections={['b']} />,
    )

    await user.click(screen.getByText('First'))
    expect(screen.getByText('git init')).toBeVisible()
    expect(screen.getByText('git add .')).toBeVisible()

    await user.click(screen.getByText('Second'))
    rerender(<CommandReferenceList groups={[...groups]} openSections={['b']} />)
    expect(screen.getByText('git init')).toBeVisible()
    expect(screen.getByText('git add .')).not.toBeVisible()
  })

  it('shows how many commands each section holds', () => {
    render(<CommandReferenceList groups={groups} openSections={[]} />)
    expect(screen.getByText('Second').closest('summary')).toHaveTextContent(
      '2 commands',
    )
    expect(screen.getByText('First').closest('summary')).toHaveTextContent(
      '1 command',
    )
  })

  it('renders inline markup in summaries', () => {
    render(<CommandReferenceList groups={groups} openSections={['b']} />)
    expect(screen.getByText('git commit').tagName).toBe('CODE')
  })
})
