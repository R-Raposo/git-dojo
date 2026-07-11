import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import WorldListPage from './WorldListPage'
import LessonPage from './LessonPage'

describe('WorldListPage', () => {
  it('renders a worlds heading and a link into a lesson', () => {
    const router = createMemoryRouter(
      [
        { path: '/', element: <WorldListPage /> },
        { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      ],
      { initialEntries: ['/'] },
    )
    render(<RouterProvider router={router} />)

    expect(screen.getByRole('heading', { name: /worlds/i })).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /open a placeholder lesson/i }),
    ).toBeInTheDocument()
  })
})
