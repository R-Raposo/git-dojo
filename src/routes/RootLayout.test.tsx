import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import RootLayout from './RootLayout'

function renderRootLayout() {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <RootLayout />,
        children: [
          { index: true, element: <div>Home</div> },
          { path: 'learn', element: <div>Learn page</div> },
        ],
      },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
}

describe('RootLayout', () => {
  it('renders a theme toggle button in the header nav', () => {
    renderRootLayout()
    expect(screen.getByRole('button', { name: /switch to (dark|light) theme/i })).toBeInTheDocument()
  })

  it('links only to Learning and Playground in the nav', () => {
    renderRootLayout()
    const nav = screen.getByRole('navigation')
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Learning', 'Playground'])
  })

  it('renders a hamburger menu button that is closed by default', () => {
    renderRootLayout()
    const menuButton = screen.getByRole('button', { name: /open menu/i })
    expect(menuButton).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens the mobile nav panel when the hamburger button is clicked, and closes it again on a second click', async () => {
    const user = userEvent.setup()
    renderRootLayout()

    const menuButton = screen.getByRole('button', { name: /open menu/i })
    await user.click(menuButton)

    expect(screen.getByRole('button', { name: /close menu/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    )

    await user.click(screen.getByRole('button', { name: /close menu/i }))
    expect(screen.getByRole('button', { name: /open menu/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('closes the mobile nav panel after a nav link is clicked', async () => {
    const user = userEvent.setup()
    renderRootLayout()

    await user.click(screen.getByRole('button', { name: /open menu/i }))
    await user.click(screen.getByRole('link', { name: 'Learning' }))

    expect(screen.getByRole('button', { name: /open menu/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('keeps the theme toggle outside the collapsible mobile nav panel', () => {
    renderRootLayout()

    const themeToggle = screen.getByRole('button', { name: /switch to (dark|light) theme/i })
    const navPanel = document.getElementById('root-layout-mobile-nav')

    expect(navPanel).not.toBeNull()
    expect(navPanel!.contains(themeToggle)).toBe(false)
  })

  it('keeps the GitHub link outside the collapsible mobile nav panel', () => {
    renderRootLayout()

    const gitHubLink = screen.getByRole('link', { name: /github/i })
    const navPanel = document.getElementById('root-layout-mobile-nav')

    expect(navPanel).not.toBeNull()
    expect(navPanel!.contains(gitHubLink)).toBe(false)
  })
})
