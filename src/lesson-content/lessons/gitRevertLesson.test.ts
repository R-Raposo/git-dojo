import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitRevertLesson } from './gitRevertLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = ['git log', 'git revert HEAD', 'git log']

describe('gitRevertLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitRevertLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitRevertLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitRevertLesson.walkthrough,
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

  it('reverts the mistaken commit cleanly, leaving it in history', () => {
    let state = gitRevertLesson.walkthroughStartingState
    state = run(state, 'git revert HEAD')

    expect(Object.keys(state.commits)).toHaveLength(4)
    const tipId = state.branches['main']
    const tip = state.commits[tipId]
    expect(tip.parents).toEqual(['c3'])
    expect(tip.message).toBe('Revert "Remove seasonal latte"')
    expect(state.commits['c3']).toBeDefined()
    expect(state.commits['c3'].message).toBe('Remove seasonal latte')
    expect(tip.tree).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\nPumpkin spice latte\n',
      'recipes.txt': 'Espresso: 18g in, 36g out\n',
    })
  })
})

describe('gitRevertLesson challenge', () => {
  const challenge = gitRevertLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitRevertLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by reverting the non-HEAD commit that deleted the recipes file', () => {
    const state = run(challenge.startingState, 'git revert d3')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('keeps the later unrelated commit intact and creates no conflict', () => {
    const state = run(challenge.startingState, 'git revert d3')
    expect(state.mergeConflict).toBeUndefined()
    const tip = state.commits[state.branches['main']]
    expect(tip.parents).toEqual(['d4'])
  })

  it('is not solved by reverting HEAD instead of the specific mistake', () => {
    const state = run(challenge.startingState, 'git revert HEAD')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
