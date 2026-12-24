import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WhatIsGitSection from './WhatIsGitSection'

let reportIntersection: (isIntersecting: boolean) => void

beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        reportIntersection = (isIntersecting) =>
          act(() =>
            callback(
              [{ isIntersecting } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            ),
          )
      }
      observe() {}
      disconnect() {}
    },
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

function renderSection() {
  render(<WhatIsGitSection id="what-is-git" />, { wrapper: MemoryRouter })
  return screen.getByRole('region', { name: /what is git\?/i })
}

const backButton = () => screen.queryByRole('button', { name: 'Back' })
const nextButton = () => screen.queryByRole('button', { name: 'Next' })

describe('WhatIsGitSection', () => {
  it('is revealed only once it has been seen', () => {
    const section = renderSection()

    reportIntersection(false)
    expect(section).not.toHaveClass('home-section-revealed')

    reportIntersection(true)
    expect(section).toHaveClass('home-section-revealed')
  })

  it('is revealed straight away without IntersectionObserver support', () => {
    vi.stubGlobal('IntersectionObserver', undefined)
    expect(renderSection()).toHaveClass('home-section-revealed')
  })

  it('starts the demo on the pre-git files with only a Next button', () => {
    renderSection()

    expect(screen.getByText(/life before git/i)).toBeInTheDocument()
    expect(screen.getByText('menu_final_REALLY.txt')).toBeInTheDocument()
    expect(nextButton()).toBeInTheDocument()
    expect(backButton()).not.toBeInTheDocument()
  })

  it('steps forward and back, showing both buttons in between', async () => {
    const user = userEvent.setup()
    renderSection()

    await user.click(nextButton()!)
    expect(screen.getByText(/Open the café/i)).toBeInTheDocument()
    expect(screen.getByText(/each dot is a commit/i)).toBeInTheDocument()
    expect(screen.queryByText('menu_final_REALLY.txt')).not.toBeInTheDocument()
    expect(nextButton()).toBeInTheDocument()

    await user.click(backButton()!)
    expect(screen.getByText('menu_final_REALLY.txt')).toBeInTheDocument()
    expect(backButton()).not.toBeInTheDocument()
    expect(nextButton()).toHaveFocus()
  })

  it('shows only a focused Back button on the last frame', async () => {
    const user = userEvent.setup()
    renderSection()

    for (let step = 0; step < 4; step++) await user.click(nextButton()!)

    expect(screen.getByText(/Merge seasonal-menu/i)).toBeInTheDocument()
    expect(nextButton()).not.toBeInTheDocument()
    expect(backButton()).toHaveFocus()
  })

  it('ends with a link into the lessons', () => {
    renderSection()

    expect(
      screen.getByRole('link', { name: /start learning/i }),
    ).toHaveAttribute('href', '/learn')
  })
})
