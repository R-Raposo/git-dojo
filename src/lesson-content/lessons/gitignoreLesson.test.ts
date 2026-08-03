import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitignoreLesson } from './gitignoreLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

// Standing in for the player creating .gitignore in the FileExplorer between
// the two `git status` steps of the walkthrough — there's no command that
// produces this; it's a direct working-tree mutation.
function createGitignore(state: RepoState): RepoState {
  return {
    ...state,
    workingDirectory: { ...state.workingDirectory, '.gitignore': '*.log\n' },
  }
}

describe('gitignoreLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitignoreLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order, with .gitignore creation spliced in before step 2', () => {
    let state = gitignoreLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false

    const inputsBeforeGitignore = ['git status']
    for (const input of inputsBeforeGitignore) {
      const parsed = parseCommand(input)
      if (!parsed.ok) throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitignoreLesson.walkthrough,
        stepIndex,
        parsed.command,
        nextState !== state,
      )
      state = nextState
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') stepIndex = advance.nextStepIndex
    }

    state = createGitignore(state)

    const inputsAfterGitignore = [
      'git status',
      'git add .',
      'git commit -m "Add specials, ignore log scratch files"',
      'git status',
      'git add shift-notes.log',
    ]
    for (const input of inputsAfterGitignore) {
      const parsed = parseCommand(input)
      if (!parsed.ok) throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitignoreLesson.walkthrough,
        stepIndex,
        parsed.command,
        nextState !== state,
      )
      state = nextState
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('leaves shift-notes.log force-staged but not committed after replaying the canonical commands', () => {
    let state = gitignoreLesson.walkthroughStartingState
    state = run(state, 'git status')
    state = createGitignore(state)
    state = run(state, 'git status')
    state = run(state, 'git add .')
    state = run(state, 'git commit -m "Add specials, ignore log scratch files"')
    state = run(state, 'git status')
    state = run(state, 'git add shift-notes.log')

    const committedTree = state.commits[state.branches['main']].tree
    expect(committedTree).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\n',
      'recipes.txt': 'Espresso: 18g in, 36g out\n',
      'specials.txt': "Today's special: cardamom bun\n",
      '.gitignore': '*.log\n',
    })
    expect(state.stagingArea).toEqual({
      ...committedTree,
      'shift-notes.log': 'Opened at 7am, quiet morning.\n',
    })
  })
})

describe('gitignoreLesson challenge', () => {
  const challenge = gitignoreLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitignoreLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by creating .gitignore before staging and committing', () => {
    let state = createGitignore(challenge.startingState)
    state = run(state, 'git add .')
    state = run(state, 'git commit -m "Add seasonal menu, ignore logs"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved if the player commits without ever creating a .gitignore', () => {
    let state = run(challenge.startingState, 'git add .')
    state = run(state, 'git commit -m "Add seasonal menu"')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })

  it('is not solved if till-report.log gets staged before .gitignore exists', () => {
    // git add . before .gitignore exists stages till-report.log too; creating
    // .gitignore and re-running git add . afterward doesn't retroactively
    // un-stage it — isIgnoredAndUntracked only skips paths still untracked.
    let state = run(challenge.startingState, 'git add .')
    state = createGitignore(state)
    state = run(state, 'git add .')
    state = run(state, 'git commit -m "Add seasonal menu, ignore logs"')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
