import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitCommitLesson } from './gitCommitLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git status',
  'git commit -m "First save"',
  'git log',
]

describe('gitCommitLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitCommitLesson.walkthrough,
        stepIndex,
        parsed.command,
      )
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('produces one commit on main whose tree matches the staged files', () => {
    let state = gitCommitLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    const tipId = state.branches['main']
    expect(tipId).toBeDefined()
    expect(state.commits[tipId].tree).toEqual(
      gitCommitLesson.walkthroughStartingState.stagingArea,
    )
    expect(state.commits[tipId].message).toBe('First save')
  })
})

describe('gitCommitLesson challenge', () => {
  const challenge = gitCommitLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitCommitLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by staging everything and committing with any message', () => {
    let state = run(challenge.startingState, 'git add .')
    state = run(state, 'git commit -m "Open for business"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved by committing only one of the two files', () => {
    let state = run(challenge.startingState, 'git add menu.txt')
    state = run(state, 'git commit -m "Just the menu"')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
