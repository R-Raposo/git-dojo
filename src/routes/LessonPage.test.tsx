import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import LessonPage from './LessonPage'
import { gitInitLesson } from '../lesson-content'
import { getProgress } from '../progress'

function renderLessonPage(lessonId: string) {
  const router = createMemoryRouter(
    [{ path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> }],
    { initialEntries: [`/world/world-1/lesson/${lessonId}`] },
  )
  render(<RouterProvider router={router} />)
}

describe('LessonPage', () => {
  it('renders a "lesson not found" fallback for an unrecognized lesson id', () => {
    renderLessonPage('not-a-real-lesson')

    expect(screen.getByText(/lesson not found/i)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /back to worlds/i }),
    ).toBeInTheDocument()
  })

  it('walks through the full lesson flow: walkthrough -> challenge -> complete', async () => {
    const user = userEvent.setup()
    renderLessonPage(gitInitLesson.id)

    expect(
      screen.getByText(gitInitLesson.walkthrough[0].narration),
    ).toBeInTheDocument()

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    expect(
      screen.queryByText(gitInitLesson.walkthrough[0].narration),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(gitInitLesson.challenge.promptText),
    ).toBeInTheDocument()

    const challengeInput = screen.getByLabelText(/git command input/i)
    await user.type(challengeInput, 'git init{Enter}')

    expect(screen.getByText(/lesson complete/i)).toBeInTheDocument()
    expect(getProgress().completedLessonIds).toContain(gitInitLesson.id)
  })

  it('stays on the same walkthrough step after a non-matching command, but still runs it against the engine', async () => {
    const user = userEvent.setup()
    renderLessonPage(gitInitLesson.id)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(
      screen.getByText(gitInitLesson.walkthrough[0].narration),
    ).toBeInTheDocument()
    expect(
      screen.getByText('nothing to commit, working tree clean'),
    ).toBeInTheDocument()
  })
})
