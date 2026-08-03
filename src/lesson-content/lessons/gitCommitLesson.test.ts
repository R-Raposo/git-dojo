import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import type { WalkthroughStep } from '../types'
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
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitCommitLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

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

  it('advances the commit step on any message, since the message is not gated', () => {
    let state = gitCommitLesson.walkthroughStartingState
    let stepIndex = 0
    for (const input of ['git status', 'git commit -m "whatever I feel like typing"']) {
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

  it('does not advance a commit step on a no-op commit (nothing left staged), even though a prior commit with a different message already matched', () => {
    const steps: WalkthroughStep[] = [
      {
        narration: 'Ship it — any message is fine.',
        command: 'git commit -m "First save"',
        accepted: [{ type: 'commit', message: 'First save' }],
      },
      {
        narration: 'Ship it again — any message is fine.',
        command: 'git commit -m "Second save"',
        accepted: [{ type: 'commit', message: 'Second save' }],
      },
    ]
    let state = gitCommitLesson.walkthroughStartingState

    // A commit at step 0 with an unrelated message still succeeds and
    // advances — the message itself is never checked, only that a real
    // commit happened.
    const firstParsed = parseCommand('git commit -m "oops"')
    if (!firstParsed.ok) throw new Error(firstParsed.error)
    let nextState = executeCommand(state, firstParsed.command).repoState
    let advance = advanceWalkthrough(steps, 0, firstParsed.command, nextState !== state)
    expect(advance).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: false })
    expect(nextState).not.toBe(state) // a real commit was created...
    state = nextState

    // Committing again with nothing staged is a genuine no-op and must not
    // be mistaken for progress even though the command shape still matches.
    const secondParsed = parseCommand('git commit -m "Second save"')
    if (!secondParsed.ok) throw new Error(secondParsed.error)
    nextState = executeCommand(state, secondParsed.command).repoState
    expect(nextState).toBe(state) // ...confirming this second commit truly did nothing.
    advance = advanceWalkthrough(steps, 1, secondParsed.command, nextState !== state)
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
