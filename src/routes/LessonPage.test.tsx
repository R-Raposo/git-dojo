import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import WorldListPage from './WorldListPage'
import LessonPage from './LessonPage'

describe('LessonPage', () => {
  it('renders the world and lesson ids from the route params', () => {
    const router = createMemoryRouter(
      [
        { path: '/', element: <WorldListPage /> },
        { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      ],
      { initialEntries: ['/world/2/lesson/3'] },
    )
    render(<RouterProvider router={router} />)

    expect(screen.getByText(/world 2, lesson 3/i)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /back to worlds/i }),
    ).toBeInTheDocument()
  })
})
