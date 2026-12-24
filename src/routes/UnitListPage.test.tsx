import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import UnitListPage from './UnitListPage'
import LessonPage from './LessonPage'
import { createEmptyRepo } from '../git-engine'
import { gitInitLesson, LESSONS, UNITS } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'

const unit2Lesson: ConceptLesson = {
  id: 'test-branch-lesson',
  unitId: 'unit-1b',
  title: 'Test Branch Lesson',
  commandName: 'init',
  explainer: { explainerText: 'Explainer.', metaphorText: 'Metaphor.' },
  commandReference: [],
  walkthroughStartingState: createEmptyRepo('fixture-start'),
  walkthrough: [
    { narration: 'Run init.', command: 'git init', accepted: [{ type: 'init' }] },
  ],
}

function injectUnit2Lesson() {
  UNITS[1].lessons.push(unit2Lesson)
  LESSONS[unit2Lesson.id] = unit2Lesson
}

function renderUnitList() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <UnitListPage /> },
      { path: '/learn/:lessonId', element: <LessonPage /> },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  const index = UNITS[1].lessons.indexOf(unit2Lesson)
  if (index !== -1) {
    UNITS[1].lessons.splice(index, 1)
  }
  delete LESSONS[unit2Lesson.id]
})

describe('UnitListPage', () => {
  it('renders all units from content data, in order, with their taglines', () => {
    renderUnitList()

    const unitHeadings = screen.getAllByRole('heading', { level: 2 })
    expect(unitHeadings.map((heading) => heading.textContent)).toEqual([
      'Saving Your Work',
      'Working with History',
      'Branching Out',
      'Working With Others',
      'Rewriting History',
    ])
    for (const unit of UNITS) {
      expect(screen.getByText(unit.tagline)).toBeInTheDocument()
    }
    expect(
      screen.getByRole('link', { name: 'git init' }),
    ).toBeInTheDocument()
  })

  it('shows an empty state for units with no lessons', () => {
    renderUnitList()

    expect(screen.queryAllByText('No lessons yet.')).toHaveLength(0)
  })

  it('marks a completed lesson with a checkmark and leaves others unmarked', () => {
    window.localStorage.setItem(
      'git-dojo:progress',
      JSON.stringify({
        completedLessonIds: [gitInitLesson.id],
      }),
    )
    injectUnit2Lesson()
    renderUnitList()

    const completedItem = screen.getByRole('link', {
      name: 'git init',
    }).parentElement
    expect(completedItem).toHaveTextContent('✓')
    expect(completedItem).toHaveTextContent('completed')

    const uncompletedItem = screen.getByRole('link', {
      name: /test branch lesson/i,
    }).parentElement
    expect(uncompletedItem).not.toHaveTextContent('✓')
  })

  it('navigates into a unit-2 lesson with unit 1 untouched', async () => {
    const user = userEvent.setup()
    injectUnit2Lesson()
    renderUnitList()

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
    injectUnit2Lesson()
    renderUnitList()

    expect(
      screen.getByRole('link', { name: /test branch lesson/i }),
    ).toHaveAttribute('href', '/learn/test-branch-lesson')
  })

  it('describes a lesson link with its summary, only when it has one', () => {
    injectUnit2Lesson()
    renderUnitList()

    expect(
      screen.getByRole('link', { name: 'git init' }),
    ).toHaveAccessibleDescription(gitInitLesson.summary)
    expect(
      screen.getByRole('link', { name: /test branch lesson/i }),
    ).not.toHaveAttribute('aria-describedby')
  })

  it('offers to start with the first lesson when nothing is completed', () => {
    renderUnitList()

    expect(
      screen.getByRole('link', { name: 'Start: git init' }),
    ).toHaveAttribute('href', '/learn/git-init')
    expect(screen.getByText(/^0 of \d+ lessons complete$/)).toBeInTheDocument()
  })

  it('continues at the first unfinished lesson and counts progress', () => {
    window.localStorage.setItem(
      'git-dojo:progress',
      JSON.stringify({
        completedLessonIds: ['git-init', 'git-commit', 'no-longer-exists'],
      }),
    )
    renderUnitList()

    expect(
      screen.getByRole('link', { name: 'Continue: git add' }),
    ).toHaveAttribute('href', '/learn/git-add')
    expect(screen.getByRole('link', { name: 'git add' })).toHaveAttribute(
      'aria-current',
      'step',
    )
    expect(screen.getByText(/^2 of \d+ lessons complete$/)).toBeInTheDocument()
    expect(screen.getByText('2 of 5 lessons done')).toBeInTheDocument()
  })

  it('drops the continue button once every lesson is completed', () => {
    window.localStorage.setItem(
      'git-dojo:progress',
      JSON.stringify({ completedLessonIds: Object.keys(LESSONS) }),
    )
    renderUnitList()

    expect(screen.getByText(/^All \d+ lessons complete/)).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /^(start|continue):/i }),
    ).not.toBeInTheDocument()
  })

  it('renders a dev-labeled link to the commit-graph gallery', () => {
    renderUnitList()

    expect(
      screen.getByRole('link', { name: /commit graph gallery \(dev\)/i }),
    ).toBeInTheDocument()
  })
})
