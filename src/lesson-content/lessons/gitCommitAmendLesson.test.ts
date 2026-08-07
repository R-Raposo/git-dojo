import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitCommitAmendLesson } from './gitCommitAmendLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git log',
  'git add menu.txt',
  'git commit --amend -m "Add menu items"',
  'git log',
]

describe('gitCommitAmendLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitCommitAmendLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitCommitAmendLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitCommitAmendLesson.walkthrough,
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

  it('replaces the tip commit in place — same lineage depth, corrected message and tree', () => {
    let state = gitCommitAmendLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    const tipId = state.branches['main']
    expect(tipId).toBeDefined()
    // The amend replaced the branch tip rather than adding a new commit on
    // top of it — the old typo'd commit is no longer main's tip, and the
    // new tip has no parents of its own (same root-commit depth as before).
    expect(tipId).not.toBe('typo-commit')
    expect(state.commits[tipId].parents).toEqual([])
    expect(state.commits[tipId].message).toBe('Add menu items')
    expect(state.commits[tipId].tree).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\nFlat white\n',
    })
  })
})

describe('gitCommitAmendLesson challenge', () => {
  const challenge = gitCommitAmendLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitCommitAmendLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by staging the forgotten file and amending, replacing the tip in place', () => {
    let state = run(challenge.startingState, 'git add recipes.txt')
    state = run(state, 'git commit --amend -m "Open the cafe"')
    const tipId = state.branches['main']
    expect(tipId).not.toBe('opening-commit')
    expect(state.commits[tipId].parents).toEqual([])
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved by staging the file without amending', () => {
    const state = run(challenge.startingState, 'git add recipes.txt')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
