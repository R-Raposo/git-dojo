import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import HomePage from './HomePage'

const scrollIntoView = vi.fn()
const scrollTo = vi.fn()

beforeEach(() => {
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(
    scrollIntoView,
  )
  vi.spyOn(window, 'scrollTo').mockImplementation(scrollTo)
})

afterEach(() => {
  vi.restoreAllMocks()
  scrollIntoView.mockReset()
  scrollTo.mockReset()
})

function renderHomePage(initialEntry = '/') {
  const router = createMemoryRouter(
    [
      { path: '/', element: <HomePage /> },
      { path: '/learn', element: <div>Learn page</div> },
    ],
    { initialEntries: [initialEntry] },
  )
  render(<RouterProvider router={router} />)
}

const sectionHeading = () =>
  screen.getByRole('heading', { name: /what is git\?/i })

const map = () =>
  within(screen.getByRole('navigation', { name: /on this page/i }))
// The hero's own button; the map links to the same section.
const heroLink = () =>
  screen.getAllByRole('link', { name: /what is git\?/i })[0]

describe('HomePage', () => {
  it('renders the hero with a link into /learn, without scrolling', () => {
    renderHomePage()

    expect(
      screen.getByRole('heading', { name: /gitdojo/i }),
    ).toBeInTheDocument()
    // One in the hero, one closing the learning section.
    const startLinks = screen.getAllByRole('link', { name: /start learning/i })
    expect(startLinks).toHaveLength(2)
    expect(startLinks[0]).toHaveAttribute('href', '/learn')
    expect(scrollIntoView).not.toHaveBeenCalled()
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('slides down to the section on every "What is git?" click', async () => {
    const user = userEvent.setup()
    renderHomePage()
    const link = heroLink()

    await user.click(link)
    expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'smooth' })
    expect(sectionHeading()).toHaveFocus()

    // The hash is already set by now; clicking again must still scroll.
    await user.click(link)
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
  })

  it('slides back up from the section', async () => {
    const user = userEvent.setup()
    renderHomePage('/#what-is-git')

    await user.click(map().getByRole('link', { name: /welcome/i }))

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(screen.getByRole('heading', { name: /gitdojo/i })).toHaveFocus()
  })

  it('puts learning between "What is git?" and the playground', () => {
    renderHomePage()

    const headings = screen.getAllByRole('heading', { level: 2 })
    expect(headings.map((heading) => heading.textContent)).toEqual([
      'What is git?',
      'Learn by doing',
      'A safe place to experiment',
    ])
    expect(
      map()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Welcome', 'What is git?', 'Learning', 'Playground'])
  })

  it('slides to the learning section from the map', async () => {
    const user = userEvent.setup()
    renderHomePage()

    await user.click(map().getByRole('link', { name: 'Learning' }))

    expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'smooth' })
    expect(
      screen.getByRole('heading', { name: /learn by doing/i }),
    ).toHaveFocus()
  })

  it('slides to the playground section from the map', async () => {
    const user = userEvent.setup()
    renderHomePage()

    await user.click(map().getByRole('link', { name: 'Playground' }))

    expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'smooth' })
    expect(
      screen.getByRole('heading', { name: /safe place to experiment/i }),
    ).toHaveFocus()
  })

  it('jumps straight to the section when loaded with its hash', () => {
    renderHomePage('/#what-is-git')

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'instant' })
    expect(sectionHeading()).toHaveFocus()
  })

  it('does not animate the slide when reduced motion is preferred', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({ matches: query.includes('reduced-motion') }) as MediaQueryList,
    )
    const user = userEvent.setup()
    renderHomePage()

    await user.click(heroLink())

    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'instant' })
  })
})
