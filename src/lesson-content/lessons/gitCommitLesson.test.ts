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
    let state = gitCommitLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitCommitLesson.walkthrough,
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

  it('matches the commit step case-insensitively', () => {
    let state = gitCommitLesson.walkthroughStartingState
    let stepIndex = 0
    for (const input of ['git status', 'git commit -m "first save"']) {
      const parsed = parseCommand(input)
      if (!parsed.ok) throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitCommitLesson.walkthrough,
        stepIndex,
        parsed.command,
        nextState !== state,
      )
      state = nextState
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') stepIndex = advance.nextStepIndex
    }
  })

  it('does not advance past the commit step on a wrong-message commit, and does not later advance on a same-text no-op commit', () => {
    let state = gitCommitLesson.walkthroughStartingState

    // Step 0: git status (matches, advances to step 1).
    const statusParsed = parseCommand('git status')
    if (!statusParsed.ok) throw new Error(statusParsed.error)
    let nextState = executeCommand(state, statusParsed.command).repoState
    let advance = advanceWalkthrough(
      gitCommitLesson.walkthrough,
      0,
      statusParsed.command,
      nextState !== state,
    )
    state = nextState
    expect(advance).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: false })

    // Wrong-message commit at step 1: creates a real commit but doesn't match the step text.
    const wrongParsed = parseCommand('git commit -m "oops"')
    if (!wrongParsed.ok) throw new Error(wrongParsed.error)
    nextState = executeCommand(state, wrongParsed.command).repoState
    advance = advanceWalkthrough(
      gitCommitLesson.walkthrough,
      1,
      wrongParsed.command,
      nextState !== state,
    )
    expect(advance).toEqual({ outcome: 'mismatch' })
    expect(nextState).not.toBe(state) // the wrong commit really was created...
    state = nextState

    // Now typing the "correct" message: nothing is staged anymore, so this is a no-op.
    const rightParsed = parseCommand('git commit -m "First save"')
    if (!rightParsed.ok) throw new Error(rightParsed.error)
    nextState = executeCommand(state, rightParsed.command).repoState
    expect(nextState).toBe(state) // ...confirming this second commit truly did nothing.
    advance = advanceWalkthrough(
      gitCommitLesson.walkthrough,
      1,
      rightParsed.command,
      nextState !== state,
    )
    expect(advance).toEqual({ outcome: 'mismatch' })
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
