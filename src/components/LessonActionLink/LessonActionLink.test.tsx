import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import LessonActionLink from './LessonActionLink'

function renderLink(icon: 'back' | 'forward') {
  render(
    <MemoryRouter>
      <LessonActionLink to="/somewhere" icon={icon}>
        Some Label
      </LessonActionLink>
    </MemoryRouter>,
  )
}

describe('LessonActionLink', () => {
  it('renders as a link with the given label and target', () => {
    renderLink('back')

    const link = screen.getByRole('link', { name: 'Some Label' })
    expect(link).toHaveAttribute('href', '/somewhere')
  })

  it('applies the shared button styling classes', () => {
    renderLink('back')

    const link = screen.getByRole('link', { name: 'Some Label' })
    expect(link).toHaveClass('btn', 'btn-secondary', 'lesson-action-link')
  })

  it('renders a decorative, non-focusable icon that does not affect the accessible name', () => {
    renderLink('forward')

    const link = screen.getByRole('link', { name: 'Some Label' })
    const icon = link.querySelector('svg')
    expect(icon).toHaveAttribute('aria-hidden', 'true')
  })
})
