import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitCheckoutLesson } from './gitCheckoutLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git branch',
  'git checkout weekend-menu',
  'git log',
  'git switch main',
  'git checkout -b espresso-experiments',
]

describe('gitCheckoutLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitCheckoutLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitCheckoutLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitCheckoutLesson.walkthrough,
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

  it('accepts git switch spellings for the checkout steps', () => {
    const viaSwitch = parseCommand('git switch weekend-menu')
    if (!viaSwitch.ok) throw new Error(viaSwitch.error)
    const nextState = executeCommand(
      gitCheckoutLesson.walkthroughStartingState,
      viaSwitch.command,
    ).repoState
    expect(
      advanceWalkthrough(
        gitCheckoutLesson.walkthrough,
        1,
        viaSwitch.command,
        nextState !== gitCheckoutLesson.walkthroughStartingState,
      ).outcome,
    ).toBe('matched')
  })

  it('ends on the new espresso-experiments branch at the base commit', () => {
    let state = gitCheckoutLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.head).toEqual({
      type: 'branch',
      branchName: 'espresso-experiments',
    })
    expect(state.branches['espresso-experiments']).toBe('c1')
    expect(state.workingDirectory).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\n',
    })
  })
})

describe('gitCheckoutLesson challenge', () => {
  const challenge = gitCheckoutLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitCheckoutLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by checkout then checkout -b', () => {
    let state = run(challenge.startingState, 'git checkout holiday-menu')
    state = run(state, 'git checkout -b spring-menu')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is solved by the switch spellings too', () => {
    let state = run(challenge.startingState, 'git switch holiday-menu')
    state = run(state, 'git switch -c spring-menu')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved by branching spring-menu off main', () => {
    const state = run(challenge.startingState, 'git checkout -b spring-menu')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
