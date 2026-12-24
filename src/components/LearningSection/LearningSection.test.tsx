import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { UNITS } from '../../lesson-content'
import LearningSection from './LearningSection'

function renderSection() {
  render(<LearningSection id="learning" />, { wrapper: MemoryRouter })
  return within(screen.getByRole('region', { name: /learn by doing/i }))
}

describe('LearningSection', () => {
  it('lists every unit in order with its tagline and lesson count', () => {
    const units = renderSection().getAllByRole('listitem')

    expect(units).toHaveLength(UNITS.length)
    UNITS.forEach((unit, index) => {
      expect(units[index]).toHaveTextContent(unit.title)
      expect(units[index]).toHaveTextContent(unit.tagline)
      expect(units[index]).toHaveTextContent(`${unit.lessons.length} lessons`)
    })
  })

  it('explains the guided flow, the challenge and the tools', () => {
    const section = renderSection()

    expect(section.getByText(/step by step/i)).toHaveTextContent(/challenge/i)
    expect(section.getByText(/terminal/i)).toHaveTextContent(
      /file explorer.*git graph/i,
    )
  })

  it('links to the lessons', () => {
    expect(
      renderSection().getByRole('link', { name: /start learning/i }),
    ).toHaveAttribute('href', '/learn')
  })
})
