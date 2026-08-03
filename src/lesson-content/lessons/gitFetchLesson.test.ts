import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitFetchLesson } from './gitFetchLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = ['git fetch', 'git log', 'git merge origin/main']

describe('gitFetchLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitFetchLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitFetchLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitFetchLesson.walkthrough,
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

  it('leaves the local branch untouched by fetch alone', () => {
    const afterFetch = run(gitFetchLesson.walkthroughStartingState, 'git fetch')
    expect(afterFetch.branches['main']).toBe(
      gitFetchLesson.walkthroughStartingState.branches['main'],
    )
    expect(afterFetch.remoteTrackingBranches['origin/main']).toBe('r2')
  })

  it('ends with the remote work merged in after the explicit merge', () => {
    let state = gitFetchLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.branches['main']).toBe('r2')
  })
})

describe('gitFetchLesson challenge', () => {
  const challenge = gitFetchLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitFetchLesson must define a challenge')
  }

  it('is satisfied by fetch alone, since the target is the unchanged local tree', () => {
    const state = run(challenge.startingState, 'git fetch')
    expect(validateGoalState(state, challenge.target)).toBe(true)
    expect(state.remoteTrackingBranches['origin/main']).toBe('r3')
  })

  it('is no longer satisfied after merging the fetched work in', () => {
    let state = run(challenge.startingState, 'git fetch')
    state = run(state, 'git merge origin/main')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
