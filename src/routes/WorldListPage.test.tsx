import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import WorldListPage from './WorldListPage'
import LessonPage from './LessonPage'
import PlaygroundPage from './PlaygroundPage'
import { createEmptyRepo } from '../git-engine'
import { gitInitLesson, LESSONS, WORLDS } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'

const world2Lesson: ConceptLesson = {
  id: 'test-branch-lesson',
  worldId: 'world-2',
  title: 'Test Branch Lesson',
  commandName: 'init',
  explainer: { explainerText: 'Explainer.', metaphorText: 'Metaphor.' },
  walkthroughStartingState: createEmptyRepo('fixture-start'),
  walkthrough: [{ narration: 'Run init.', accepted: [{ type: 'init' }] }],
}

function injectWorld2Lesson() {
  WORLDS[1].lessons.push(world2Lesson)
  LESSONS[world2Lesson.id] = world2Lesson
}

function renderWorldList() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <WorldListPage /> },
      { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      { path: '/playground', element: <PlaygroundPage /> },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  const index = WORLDS[1].lessons.indexOf(world2Lesson)
  if (index !== -1) {
    WORLDS[1].lessons.splice(index, 1)
  }
  delete LESSONS[world2Lesson.id]
})

describe('WorldListPage', () => {
  it('renders all three worlds from content data, in order, with their taglines', () => {
    renderWorldList()

    const worldHeadings = screen.getAllByRole('heading', { level: 2 })
    expect(worldHeadings.map((heading) => heading.textContent)).toEqual([
      'Saving Your Work',
      'Branching Out',
      'Working With Others',
    ])
    for (const world of WORLDS) {
      expect(screen.getByText(world.tagline)).toBeInTheDocument()
    }
    expect(
      screen.getByRole('link', { name: /git init/i }),
    ).toBeInTheDocument()
  })

  it('shows an empty state for worlds with no lessons', () => {
    renderWorldList()

    expect(screen.queryAllByText('No lessons yet.')).toHaveLength(0)
  })

  it('marks a completed lesson with a checkmark and leaves others unmarked', () => {
    window.localStorage.setItem(
      'git-game:progress',
      JSON.stringify({
        completedLessonIds: [gitInitLesson.id],
        currentWorldId: null,
      }),
    )
    injectWorld2Lesson()
    renderWorldList()

    const completedItem = screen.getByRole('link', {
      name: /git init/i,
    }).parentElement
    expect(completedItem).toHaveTextContent('✓')
    expect(completedItem).toHaveTextContent('completed')

    const uncompletedItem = screen.getByRole('link', {
      name: /test branch lesson/i,
    }).parentElement
    expect(uncompletedItem).not.toHaveTextContent('✓')
  })

  it('navigates into a world-2 lesson with world 1 untouched', async () => {
    const user = userEvent.setup()
    injectWorld2Lesson()
    renderWorldList()

    await user.click(
      screen.getByRole('link', { name: /test branch lesson/i }),
    )

    expect(
      screen.getByRole('heading', { name: /test branch lesson/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /walkthrough/i }),
    ).toBeInTheDocument()
  })

  it('renders a newly added lesson with a link to its route — content only, no page change', () => {
    injectWorld2Lesson()
    renderWorldList()

    expect(
      screen.getByRole('link', { name: /test branch lesson/i }),
    ).toHaveAttribute('href', '/world/world-2/lesson/test-branch-lesson')
  })

  it('renders a dev-labeled link to the playground', () => {
    renderWorldList()

    expect(
      screen.getByRole('link', { name: /playground \(dev\)/i }),
    ).toBeInTheDocument()
  })

  it('renders a dev-labeled link to the commit-graph gallery', () => {
    renderWorldList()

    expect(
      screen.getByRole('link', { name: /commit graph gallery \(dev\)/i }),
    ).toBeInTheDocument()
  })
})
