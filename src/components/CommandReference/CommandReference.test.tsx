import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import CommandReference from './CommandReference'

const groups = [
  {
    id: 'this-lesson',
    heading: 'This lesson',
    entries: [{ syntax: 'git merge <branch>', summary: 'Merge a branch.' }],
  },
  {
    id: 'unit-1',
    heading: 'Basics',
    entries: [{ syntax: 'git add .', summary: 'Stage it, then `git commit`.' }],
  },
]

describe('CommandReference', () => {
  it('starts closed', () => {
    render(<CommandReference groups={groups} openSections={['this-lesson']} />)

    expect(
      screen.getByRole('button', { name: 'Show commands' }),
    ).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('git merge <branch>')).not.toBeVisible()
  })

  it('opens and closes the panel it controls', async () => {
    const user = userEvent.setup()
    render(<CommandReference groups={groups} openSections={['this-lesson']} />)

    await user.click(screen.getByRole('button', { name: 'Show commands' }))

    const button = screen.getByRole('button', { name: 'Hide commands' })
    const syntax = screen.getByText('git merge <branch>')
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(syntax).toBeVisible()
    expect(
      document.getElementById(button.getAttribute('aria-controls')!),
    ).toContainElement(syntax)

    await user.click(button)

    expect(
      screen.getByRole('button', { name: 'Show commands' }),
    ).toBeInTheDocument()
    expect(syntax).not.toBeVisible()
  })

  it('renders nothing when there are no commands at all', () => {
    const { container } = render(
      <CommandReference groups={[]} openSections={[]} />,
    )
    expect(container).toBeEmptyDOMElement()
  })
})
