import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitTagLesson } from './gitTagLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git log',
  'git tag v1.0',
  'git add menu.txt',
  'git commit -m "Add oat milk latte"',
  'git log',
]

describe('gitTagLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitTagLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitTagLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitTagLesson.walkthrough,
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

  it('tags the current tip, then leaves the tag behind once main advances', () => {
    let state = gitTagLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.tags).toEqual({ 'v1.0': 'launch-commit' })
    const mainTip = state.branches['main']
    expect(mainTip).toBeDefined()
    expect(mainTip).not.toBe('launch-commit')
    expect(state.commits[mainTip].parents).toEqual(['launch-commit'])
  })
})

describe('gitTagLesson challenge', () => {
  const challenge = gitTagLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitTagLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by tagging the current commit v1.0', () => {
    const state = run(challenge.startingState, 'git tag v1.0')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved by tagging under a different name', () => {
    const state = run(challenge.startingState, 'git tag v0.9')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
