import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import CommandReference from './CommandReference'

const current = [{ syntax: 'git merge <branch>', summary: 'Merge a branch.' }]
const earlier = [
  { syntax: 'git add .', summary: 'Stage it, then `git commit`.' },
]

describe('CommandReference', () => {
  it('starts closed', () => {
    render(<CommandReference current={current} earlier={earlier} />)

    expect(
      screen.getByRole('button', { name: 'Show commands' }),
    ).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText('git merge <branch>')).not.toBeVisible()
  })

  it('opens and closes the panel it controls', async () => {
    const user = userEvent.setup()
    render(<CommandReference current={current} earlier={earlier} />)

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

  it("shows this lesson's commands before earlier ones, with inline markup in summaries", async () => {
    const user = userEvent.setup()
    render(<CommandReference current={current} earlier={earlier} />)
    await user.click(screen.getByRole('button', { name: 'Show commands' }))

    expect(
      screen
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['This lesson', 'Earlier lessons'])
    expect(screen.getByText('git commit').tagName).toBe('CODE')
  })

  it('omits an empty group along with its heading', async () => {
    const user = userEvent.setup()
    render(<CommandReference current={[]} earlier={earlier} />)
    await user.click(screen.getByRole('button', { name: 'Show commands' }))

    expect(screen.queryByText('This lesson')).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Earlier lessons' }),
    ).toBeVisible()
  })

  it('renders nothing when there are no commands at all', () => {
    const { container } = render(<CommandReference current={[]} earlier={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
