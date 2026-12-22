import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, Outlet, RouterProvider, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import LessonPage from './LessonPage'
import { LESSONS } from '../lesson-content'
import { gitInitLesson } from '../lesson-content'
import type { ConceptLesson, GoalStateChallenge } from '../lesson-content'
import { getProgress } from '../progress'
import { createEmptyRepo } from '../git-engine'

const challengeLessonChallenge: GoalStateChallenge = {
  walkthroughCompleteText: 'You ran init once. Now do it again, on your own.',
  promptText: 'Now initialize it again, on your own.',
  startingState: createEmptyRepo('challenge-start'),
  target: {
    branches: {},
    head: { type: 'branch', branchName: 'main' },
  },
}

const challengeLesson: ConceptLesson = {
  id: 'test-lesson-with-challenge',
  unitId: 'unit-1',
  title: 'Test Lesson With Challenge',
  commandName: 'init',
  explainer: {
    explainerText: 'Explainer text.',
    metaphorText: 'Metaphor text.',
  },
  commandReference: [],
  walkthroughStartingState: {
    ...createEmptyRepo('walkthrough-start'),
    workingDirectory: { 'notes.txt': 'draft' },
  },
  walkthrough: [
    {
      narration: 'Run init to begin.',
      command: 'git init',
      accepted: [{ type: 'init' }],
    },
  ],
  challenge: challengeLessonChallenge,
}

const commitStepLesson: ConceptLesson = {
  id: 'test-lesson-commit-step',
  unitId: 'unit-1',
  title: 'Test Lesson With A Commit Step',
  commandName: 'commit',
  explainer: {
    explainerText: 'Explainer text.',
    metaphorText: 'Metaphor text.',
  },
  commandReference: [],
  walkthroughStartingState: {
    ...createEmptyRepo(),
    stagingArea: { 'menu.txt': 'Espresso\n' },
    workingDirectory: { 'menu.txt': 'Espresso\n', 'notes.txt': 'draft' },
  },
  walkthrough: [
    {
      narration: 'Ship it with git commit -m "Save it".',
      command: 'git commit -m "Save it"',
      accepted: [{ type: 'commit', message: 'Save it' }],
    },
    {
      narration: 'Ship a second save point.',
      command: 'git commit -m "Save it again"',
      accepted: [{ type: 'commit', message: 'Save it again' }],
    },
  ],
}

const fileEditingLesson: ConceptLesson = {
  id: 'test-lesson-file-editing',
  unitId: 'unit-1',
  title: 'Test Lesson With File Editing',
  commandName: 'add',
  allowsFileEditing: true,
  explainer: {
    explainerText: 'Explainer text.',
    metaphorText: 'Metaphor text.',
  },
  commandReference: [],
  walkthroughStartingState: {
    ...createEmptyRepo(),
    workingDirectory: { 'notes.txt': 'draft' },
  },
  walkthrough: [
    {
      narration: 'Stage notes.txt.',
      command: 'git add notes.txt',
      accepted: [{ type: 'add', filePaths: ['notes.txt'] }],
    },
  ],
}

LESSONS[challengeLesson.id] = challengeLesson
LESSONS[commitStepLesson.id] = commitStepLesson
LESSONS[fileEditingLesson.id] = fileEditingLesson

// Mirrors RootLayout's key={location.pathname} Outlet: forces LessonPage to
// remount when navigating between the walkthrough and challenge routes,
// since both render the same component type at the same tree position.
function TestLayout() {
  const location = useLocation()
  return <Outlet key={location.pathname} />
}

function renderLessonPage(lessonId: string) {
  const router = createMemoryRouter(
    [
      {
        element: <TestLayout />,
        children: [
          { path: '/learn/:lessonId', element: <LessonPage /> },
          {
            path: '/learn/:lessonId/challenge',
            element: <LessonPage startInChallenge />,
          },
        ],
      },
    ],
    { initialEntries: [`/learn/${lessonId}`] },
  )
  render(<RouterProvider router={router} />)
}

function renderLessonChallengePage(lessonId: string) {
  const router = createMemoryRouter(
    [
      {
        element: <TestLayout />,
        children: [
          { path: '/learn/:lessonId', element: <LessonPage /> },
          {
            path: '/learn/:lessonId/challenge',
            element: <LessonPage startInChallenge />,
          },
        ],
      },
    ],
    { initialEntries: [`/learn/${lessonId}/challenge`] },
  )
  render(<RouterProvider router={router} />)
}

function stubMobileViewport() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: true,
      media: '',
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  )
}

describe('LessonPage', () => {
  it('renders a "lesson not found" fallback for an unrecognized lesson id', () => {
    renderLessonPage('not-a-real-lesson')

    expect(screen.getByText(/lesson not found/i)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /back to units/i }),
    ).toBeInTheDocument()
  })

  it('completes a lesson with no challenge right after its walkthrough', async () => {
    const user = userEvent.setup()
    renderLessonPage(gitInitLesson.id)

    expect(
      screen.getByRole('heading', { name: /walkthrough/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(gitInitLesson.walkthrough[0].narration),
    ).toBeInTheDocument()

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    expect(
      screen.getByRole('heading', { name: /lesson complete/i }),
    ).toBeInTheDocument()
    expect(getProgress().completedLessonIds).toContain(gitInitLesson.id)
  })

  it('walks through a lesson that has a challenge: walkthrough -> walkthroughComplete -> challenge -> complete, only resetting the Terminal when the player starts the challenge', async () => {
    const user = userEvent.setup()
    renderLessonPage(challengeLesson.id)

    expect(
      screen.getByText(challengeLesson.walkthrough[0].narration),
    ).toBeInTheDocument()

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    // Walkthrough is complete, but the transition to the challenge has not
    // happened yet: the player must still see the last command's output.
    expect(
      screen.getByRole('heading', { name: /walkthrough complete/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(challengeLessonChallenge.walkthroughCompleteText),
    ).toBeInTheDocument()
    expect(screen.getByText('git init')).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: /your challenge/i }),
    ).not.toBeInTheDocument()

    const startChallengeButton = screen.getByRole('button', {
      name: /start challenge/i,
    })
    await user.click(startChallengeButton)

    expect(
      screen.getByRole('heading', { name: /your challenge/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(challengeLessonChallenge.promptText),
    ).toBeInTheDocument()
    expect(screen.queryByText('git init')).not.toBeInTheDocument()

    const challengeInput = screen.getByLabelText(/git command input/i)
    await user.type(challengeInput, 'git init{Enter}')

    expect(
      screen.getByRole('heading', { name: /lesson complete/i }),
    ).toBeInTheDocument()
    expect(getProgress().completedLessonIds).toContain(challengeLesson.id)
  })

  it('resets the FileExplorer, in lockstep with the Terminal, when the player starts the challenge', async () => {
    const user = userEvent.setup()
    renderLessonPage(challengeLesson.id)

    // Select a file in the walkthrough phase's FileExplorer.
    await user.click(screen.getByRole('button', { name: 'notes.txt' }))
    expect(screen.getByRole('button', { name: 'notes.txt' })).toHaveClass(
      'file-explorer-entry-selected',
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    const startChallengeButton = screen.getByRole('button', {
      name: /start challenge/i,
    })
    await user.click(startChallengeButton)

    // The FileExplorer should have remounted fresh: the still-selected file
    // from the walkthrough must not have survived the transition, and the
    // challenge's own starting state has no files at all.
    expect(screen.queryByRole('button', { name: 'notes.txt' })).not.toBeInTheDocument()
  })

  it('stays on the same walkthrough step after a non-matching command, but still runs it against the engine', async () => {
    const user = userEvent.setup()
    renderLessonPage(gitInitLesson.id)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(
      screen.getByRole('heading', { name: /walkthrough/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(gitInitLesson.walkthrough[0].narration),
    ).toBeInTheDocument()
    expect(
      screen.getByText('error: not a git repository — run git init first'),
    ).toBeInTheDocument()
  })

  it('advances a commit step regardless of the exact message typed', async () => {
    const user = userEvent.setup()
    renderLessonPage(commitStepLesson.id)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git commit -m "whatever I feel like typing"{Enter}')

    // Advanced past step 0 onto step 1's narration — the message was never
    // checked, only that a real commit happened.
    expect(
      screen.getByText(commitStepLesson.walkthrough[1].narration),
    ).toBeInTheDocument()
  })

  it('does not advance a commit step on a no-op commit (nothing left staged)', async () => {
    const user = userEvent.setup()
    renderLessonPage(commitStepLesson.id)

    const input = screen.getByLabelText(/git command input/i)

    // Real commit: advances to step 1.
    await user.type(input, 'git commit -m "Save it"{Enter}')
    expect(
      screen.getByText(commitStepLesson.walkthrough[1].narration),
    ).toBeInTheDocument()

    // Nothing is staged anymore, so this second commit is a genuine no-op
    // and must not be mistaken for completing step 1.
    await user.type(input, 'git commit -m "Save it again"{Enter}')
    expect(
      screen.getByText('nothing to commit, working tree clean'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: /lesson complete/i }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(commitStepLesson.walkthrough[1].narration),
    ).toBeInTheDocument()
  })

  it('renders a FileExplorer above the Terminal showing the lesson starting state, and its files are visible to git add', async () => {
    const user = userEvent.setup()
    renderLessonPage(challengeLesson.id)

    expect(screen.getByRole('button', { name: 'notes.txt' })).toBeInTheDocument()

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')
    await user.type(input, 'git add notes.txt{Enter}')
    await user.type(input, 'git status{Enter}')

    expect(screen.getByText('staged: notes.txt')).toBeInTheDocument()
  })

  it('disables the FileExplorer create/delete/rename/edit controls and double-click editing during a lesson', async () => {
    const user = userEvent.setup()
    renderLessonPage(challengeLesson.id)

    expect(screen.getByRole('button', { name: '+ File' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '+ Folder' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Rename' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled()

    await user.dblClick(screen.getByRole('button', { name: 'notes.txt' }))

    expect(screen.queryByLabelText('Editing notes.txt')).not.toBeInTheDocument()
  })

  it('enables the FileExplorer controls for a lesson that opts into file editing', async () => {
    const user = userEvent.setup()
    renderLessonPage(fileEditingLesson.id)

    expect(screen.getByRole('button', { name: '+ File' })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: '+ Folder' })).not.toBeDisabled()

    await user.dblClick(screen.getByRole('button', { name: 'notes.txt' }))

    expect(screen.getByLabelText('Editing notes.txt')).toBeInTheDocument()
  })

  describe('"Skip to Challenge" link during the walkthrough', () => {
    it('is shown during the walkthrough for a lesson with a challenge, and links to the challenge route', () => {
      renderLessonPage(challengeLesson.id)

      const skipLink = screen.getByRole('link', { name: /skip to challenge/i })
      expect(skipLink).toHaveAttribute(
        'href',
        `/learn/${challengeLesson.id}/challenge`,
      )
    })

    it('is not shown during the walkthrough for a lesson with no challenge', () => {
      renderLessonPage(gitInitLesson.id)

      expect(
        screen.queryByRole('link', { name: /skip to challenge/i }),
      ).not.toBeInTheDocument()
    })

    it('navigates straight into the challenge phase when clicked', async () => {
      const user = userEvent.setup()
      renderLessonPage(challengeLesson.id)

      const skipLink = screen.getByRole('link', { name: /skip to challenge/i })
      await user.click(skipLink)

      expect(
        await screen.findByRole('heading', { name: /your challenge/i }),
      ).toBeInTheDocument()
      expect(
        screen.getByText(challengeLessonChallenge.promptText),
      ).toBeInTheDocument()
    })

    it('renders side by side with "Back to units" in one action row during the walkthrough', () => {
      renderLessonPage(challengeLesson.id)

      const skipLink = screen.getByRole('link', { name: /skip to challenge/i })
      const backLink = screen.getByRole('link', { name: /back to units/i })

      expect(skipLink.parentElement).toBe(backLink.parentElement)
    })
  })

  describe('direct challenge route (startInChallenge)', () => {
    it('renders straight into the challenge phase, seeded from challenge.startingState, with no walkthrough UI', () => {
      renderLessonChallengePage(challengeLesson.id)

      expect(
        screen.getByRole('heading', { name: /your challenge/i }),
      ).toBeInTheDocument()
      expect(
        screen.getByText(challengeLessonChallenge.promptText),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('heading', { name: /^walkthrough$/i }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('heading', { name: /walkthrough complete/i }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByText(challengeLesson.walkthrough[0].narration),
      ).not.toBeInTheDocument()
    })

    it('completes the lesson via the direct challenge route the same way as the normal flow', async () => {
      const user = userEvent.setup()
      renderLessonChallengePage(challengeLesson.id)

      const input = screen.getByLabelText(/git command input/i)
      await user.type(input, 'git init{Enter}')

      expect(
        screen.getByRole('heading', { name: /lesson complete/i }),
      ).toBeInTheDocument()
      expect(getProgress().completedLessonIds).toContain(challengeLesson.id)
    })

    it('renders a "no challenge for this lesson" fallback for a lesson with no challenge, instead of crashing', () => {
      renderLessonChallengePage(gitInitLesson.id)

      expect(
        screen.getByText(/no challenge for this lesson/i),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('link', { name: /back to units/i }),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('heading', { name: /your challenge/i }),
      ).not.toBeInTheDocument()
    })
  })
})

describe('LessonPage command reference', () => {
  const addOrigin = 'git remote add origin https://cafe.example/menu.git{Enter}'
  const addSyntax = 'git remote add <name> <url>'

  it('is absent during the walkthrough, then closed when the challenge starts', async () => {
    const user = userEvent.setup()
    renderLessonPage('git-remote')
    expect(screen.queryByRole('button', { name: 'Show commands' })).not.toBeInTheDocument()

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git remote{Enter}')
    await user.type(input, addOrigin)
    await user.type(input, 'git remote{Enter}')
    expect(screen.queryByRole('button', { name: 'Show commands' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /start challenge/i }))
    expect(screen.getByRole('button', { name: 'Show commands' })).toBeInTheDocument()
    expect(screen.getByText(addSyntax)).not.toBeVisible()
  })

  it("opens the sections the lesson's challenge asks for", async () => {
    const user = userEvent.setup()
    renderLessonChallengePage('git-merge')
    await user.click(screen.getByRole('button', { name: 'Show commands' }))

    expect(screen.getByText('git merge <branch>')).toBeVisible()
    expect(screen.getByText('git commit -m "<message>"')).toBeVisible()
    expect(screen.getByText('git tag')).not.toBeVisible()
  })

  it('opens on the direct challenge route without disturbing the terminal, and goes away on completion', async () => {
    const user = userEvent.setup()
    renderLessonChallengePage('git-remote')

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git nope{Enter}')
    await user.click(screen.getByRole('button', { name: 'Show commands' }))

    expect(screen.getByText(addSyntax)).toBeVisible()
    expect(screen.getByText('git add .')).not.toBeVisible()
    await user.click(screen.getByRole('heading', { name: 'Saving Your Work' }))
    expect(screen.getByText('git add .')).toBeVisible()
    expect(screen.queryByText('git clone')).not.toBeInTheDocument()
    expect(screen.getByText('git nope')).toBeInTheDocument()

    await user.type(input, addOrigin)
    expect(screen.getByRole('heading', { name: /lesson complete/i })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /commands/i })).not.toBeInTheDocument()
  })
})

describe('LessonPage mobile layout', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders a Lesson/Workspace/Graph tab switcher instead of the resizable desktop layout', () => {
    stubMobileViewport()
    renderLessonPage(gitInitLesson.id)

    expect(screen.getByRole('tab', { name: 'Lesson' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Workspace' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Graph' })).toBeInTheDocument()
    expect(screen.queryByTestId('resizable-panels-column')).not.toBeInTheDocument()
  })

  it('shows the Lesson tab by default, with the walkthrough narration visible', () => {
    stubMobileViewport()
    renderLessonPage(gitInitLesson.id)

    expect(screen.getByText(gitInitLesson.walkthrough[0].narration)).toBeVisible()
  })

  it('still lets a typed command in the Terminal (under the Workspace tab) advance the walkthrough', async () => {
    stubMobileViewport()
    const user = userEvent.setup()
    renderLessonPage(gitInitLesson.id)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    await user.click(screen.getByRole('tab', { name: 'Lesson' }))
    expect(screen.getByRole('heading', { name: /lesson complete/i })).toBeInTheDocument()
  })
})
