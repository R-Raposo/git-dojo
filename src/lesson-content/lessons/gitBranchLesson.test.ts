import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitBranchLesson } from './gitBranchLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git branch',
  'git branch weekend-menu',
  'git branch',
]

describe('gitBranchLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitBranchLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitBranchLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitBranchLesson.walkthrough,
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

  it('ends with weekend-menu at the same commit as main, HEAD unmoved', () => {
    let state = gitBranchLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.branches['weekend-menu']).toBe(state.branches['main'])
    expect(state.head).toEqual({ type: 'branch', branchName: 'main' })
  })
})

describe('gitBranchLesson challenge', () => {
  const challenge = gitBranchLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitBranchLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by creating the experiment branch', () => {
    const state = run(challenge.startingState, 'git branch experiment')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is also solved by checkout -b followed by switching back', () => {
    let state = run(challenge.startingState, 'git checkout -b experiment')
    expect(validateGoalState(state, challenge.target)).toBe(false)
    state = run(state, 'git switch main')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
