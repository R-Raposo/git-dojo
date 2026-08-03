import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitAddLesson } from './gitAddLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git status',
  'git add menu.txt',
  'git status',
  'git add .',
  'git restore --staged recipes.txt',
  'git status',
]

describe('gitAddLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitAddLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitAddLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitAddLesson.walkthrough,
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

  it('leaves only menu.txt staged after replaying the canonical commands', () => {
    let state = gitAddLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.stagingArea).toEqual({
      'menu.txt': gitAddLesson.walkthroughStartingState.workingDirectory['menu.txt'],
    })
  })
})

describe('gitAddLesson challenge', () => {
  const challenge = gitAddLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitAddLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by staging exactly menu.txt and specials.txt', () => {
    const state = run(challenge.startingState, 'git add menu.txt specials.txt')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is recoverable after over-staging with git add .', () => {
    let state = run(challenge.startingState, 'git add .')
    expect(validateGoalState(state, challenge.target)).toBe(false)
    state = run(state, 'git restore --staged scratch.txt')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
