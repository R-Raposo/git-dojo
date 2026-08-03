import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { status } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitStatusLesson } from './gitStatusLesson'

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
  'git commit -m "Ship the dock"',
  'git status',
]

describe('gitStatusLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitStatusLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('starts with all three visible states present at once', () => {
    const statuses = status(gitStatusLesson.walkthroughStartingState)
    expect(statuses['menu.txt']).toBe('modified')
    expect(statuses['recipes.txt']).toBe('staged')
    expect(statuses['specials.txt']).toBe('untracked')
    expect(statuses['prices.txt']).toBe('committed')
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitStatusLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitStatusLesson.walkthrough,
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

  it('ends with only specials.txt untracked after the canonical replay', () => {
    let state = gitStatusLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    const statuses = status(state)
    expect(statuses['specials.txt']).toBe('untracked')
    expect(statuses['menu.txt']).toBe('committed')
    expect(statuses['recipes.txt']).toBe('committed')
    expect(statuses['prices.txt']).toBe('committed')
  })
})

describe('gitStatusLesson challenge', () => {
  const challenge = gitStatusLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitStatusLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by staging everything and committing', () => {
    let state = run(challenge.startingState, 'git add .')
    state = run(state, 'git commit -m "Clean up"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
    const statuses = status(state)
    for (const fileStatus of Object.values(statuses)) {
      expect(fileStatus).toBe('committed')
    }
  })

  it('is not solved by committing without staging the untracked file', () => {
    let state = run(challenge.startingState, 'git add menu.txt')
    state = run(state, 'git commit -m "Partial"')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
