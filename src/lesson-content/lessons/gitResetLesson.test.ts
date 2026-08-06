import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitResetLesson } from './gitResetLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git log',
  'git reset --soft HEAD~1',
  'git status',
  'git reset --mixed HEAD~1',
  'git status',
]

describe('gitResetLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitResetLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitResetLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitResetLesson.walkthrough,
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

  it('ends with the fix unstaged but still present in the working directory', () => {
    let state = gitResetLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.branches.main).toBe('c1')
    expect(state.stagingArea).toEqual({ 'menu.txt': 'Espresso\nFilter coffee\n' })
    expect(state.workingDirectory['specials.txt']).toBe('Weekend Special: Pumpkin Latte\n')
  })

  it('allows file editing, since the challenge requires hand-editing specials.txt', () => {
    expect(gitResetLesson.allowsFileEditing).toBe(true)
  })
})

describe('gitResetLesson challenge', () => {
  const challenge = gitResetLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitResetLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by the one-liner --mixed path', () => {
    let state = run(challenge.startingState, 'git reset --mixed HEAD~1')
    state = { ...state, workingDirectory: { ...state.workingDirectory, 'specials.txt': 'Weekend Special: Pumpkin Latte\n' } }
    state = run(state, 'git add specials.txt')
    state = run(state, 'git commit -m "Add weekend specials"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is solved by the --soft + restore --staged path', () => {
    let state = run(challenge.startingState, 'git reset --soft HEAD~1')
    state = run(state, 'git restore --staged specials.txt')
    state = { ...state, workingDirectory: { ...state.workingDirectory, 'specials.txt': 'Weekend Special: Pumpkin Latte\n' } }
    state = run(state, 'git add specials.txt')
    state = run(state, 'git commit -m "Add weekend specials"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
