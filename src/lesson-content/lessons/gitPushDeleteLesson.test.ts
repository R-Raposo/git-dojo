import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitPushDeleteLesson } from './gitPushDeleteLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git branch',
  'git push origin --delete feature',
  'git branch -d feature',
]

describe('gitPushDeleteLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitPushDeleteLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitPushDeleteLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitPushDeleteLesson.walkthrough,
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

  it('ends with feature gone from both origin and the local branches', () => {
    let state = gitPushDeleteLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.remotes['origin'].branches['feature']).toBeUndefined()
    expect(state.branches['feature']).toBeUndefined()
    expect(state.remoteTrackingBranches['origin/feature']).toBeUndefined()
    // main is untouched throughout
    expect(state.branches['main']).toBe(gitPushDeleteLesson.walkthroughStartingState.branches['main'])
  })
})

describe('gitPushDeleteLesson challenge', () => {
  const challenge = gitPushDeleteLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitPushDeleteLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by deleting the remote branch', () => {
    const state = run(challenge.startingState, 'git push origin --delete experiment')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
