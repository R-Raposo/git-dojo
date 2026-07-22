import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import HomePage from './HomePage'

function renderHomePage() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <HomePage /> },
      { path: '/learn', element: <div>Learn page</div> },
      { path: '/what-is-git', element: <div>What is git page</div> },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
}

describe('HomePage', () => {
  it('renders a heading and links into /learn and /what-is-git', () => {
    renderHomePage()

    expect(
      screen.getByRole('heading', { name: /git learning game/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /start learning/i }),
    ).toHaveAttribute('href', '/learn')
    expect(
      screen.getByRole('link', { name: /what is git\?/i }),
    ).toHaveAttribute('href', '/what-is-git')
  })

  it('renders the decorative background graph as a presentational, non-focusable element', () => {
    renderHomePage()

    const decoration = screen.getByTestId('home-bg-graph')
    expect(decoration).toHaveAttribute('aria-hidden', 'true')
  })
})
