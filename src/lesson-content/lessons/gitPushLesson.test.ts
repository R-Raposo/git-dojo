import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitPushLesson } from './gitPushLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = ['git status', 'git push', 'git push']

describe('gitPushLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitPushLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitPushLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitPushLesson.walkthrough,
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

  it('the second (no-op) push still advances the walkthrough because that step allows it', () => {
    const secondStepState = executeCommand(
      gitPushLesson.walkthroughStartingState,
      { type: 'status' },
    ).repoState
    const afterFirstPush = executeCommand(secondStepState, { type: 'push' }).repoState
    const afterSecondPush = executeCommand(afterFirstPush, { type: 'push' }).repoState
    expect(afterSecondPush).toBe(afterFirstPush) // confirms the second push is a genuine no-op

    const advance = advanceWalkthrough(
      gitPushLesson.walkthrough,
      2,
      { type: 'push' },
      afterSecondPush !== afterFirstPush,
    )
    expect(advance).toEqual({ outcome: 'matched', nextStepIndex: 3, complete: true })
  })

  it('ends with origin matching the local branch', () => {
    let state = gitPushLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.remotes['origin'].branches['main']).toBe(state.branches['main'])
  })
})

describe('gitPushLesson challenge', () => {
  const challenge = gitPushLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitPushLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by pushing', () => {
    const state = run(challenge.startingState, 'git push')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
