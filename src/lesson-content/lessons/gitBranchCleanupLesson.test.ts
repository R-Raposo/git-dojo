import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitBranchCleanupLesson } from './gitBranchCleanupLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git branch',
  'git branch -d weekend-menu',
  'git branch',
  'git branch -m main trunk',
  'git branch',
]

describe('gitBranchCleanupLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitBranchCleanupLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitBranchCleanupLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitBranchCleanupLesson.walkthrough,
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

  it('accepts -D as a delete equivalent for the same step', () => {
    const viaForce = parseCommand('git branch -D weekend-menu')
    if (!viaForce.ok) throw new Error(viaForce.error)
    const nextState = executeCommand(
      gitBranchCleanupLesson.walkthroughStartingState,
      viaForce.command,
    ).repoState
    expect(
      advanceWalkthrough(
        gitBranchCleanupLesson.walkthrough,
        1,
        viaForce.command,
        nextState !== gitBranchCleanupLesson.walkthroughStartingState,
      ).outcome,
    ).toBe('matched')
  })

  it('ends with only trunk remaining, pointing at the merged commit', () => {
    let state = gitBranchCleanupLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.branches).toEqual({ trunk: 'c2' })
    expect(state.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })
})

describe('gitBranchCleanupLesson challenge', () => {
  const challenge = gitBranchCleanupLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitBranchCleanupLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by renaming daily-special without switching to it', () => {
    const state = run(challenge.startingState, 'git branch -m daily-special seasonal-special')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved if daily-special is left unrenamed', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is not solved if the player switches onto the renamed branch', () => {
    let state = run(challenge.startingState, 'git branch -m daily-special seasonal-special')
    state = run(state, 'git checkout seasonal-special')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
