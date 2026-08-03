import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitPullLesson } from './gitPullLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git pull',
  'git status',
  'git checkout --theirs menu.txt',
  'git add menu.txt',
  'git commit -m "Merge origin/main"',
]

describe('gitPullLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitPullLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitPullLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitPullLesson.walkthrough,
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

  it('opens with a genuine conflict and ends resolved with a two-parent commit', () => {
    let state = run(gitPullLesson.walkthroughStartingState, 'git pull')
    expect(state.mergeConflict).toBeDefined()

    for (const input of canonicalWalkthroughInputs.slice(1)) {
      state = run(state, input)
    }
    expect(state.mergeConflict).toBeUndefined()
    const tip = state.commits[state.branches['main']]
    expect(tip.parents).toHaveLength(2)
    expect(tip.tree['menu.txt']).toBe('Espresso\nFilter coffee\nFlat white\n')
  })
})

describe('gitPullLesson challenge', () => {
  const challenge = gitPullLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitPullLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by a clean, conflict-free pull', () => {
    const state = run(challenge.startingState, 'git pull')
    expect(state.mergeConflict).toBeUndefined()
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
