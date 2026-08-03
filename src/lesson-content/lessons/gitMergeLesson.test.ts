import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitMergeLesson } from './gitMergeLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git merge recipes-update',
  'git log',
  'git merge weekend-menu',
  'git merge price-hike',
  'git status',
  'git checkout --ours recipes.txt',
  'git add recipes.txt',
  'git commit -m "Merge price-hike"',
]

describe('gitMergeLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitMergeLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitMergeLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitMergeLesson.walkthrough,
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

  it('replays through ff, clean 3-way, and a resolved conflict', () => {
    let state = gitMergeLesson.walkthroughStartingState

    state = run(state, 'git merge recipes-update')
    expect(state.branches['main']).toBe('c2')

    state = run(state, 'git merge weekend-menu')
    const threeWayTip = state.commits[state.branches['main']]
    expect(threeWayTip.parents).toEqual(['c2', 'c3'])

    state = run(state, 'git merge price-hike')
    expect(state.mergeConflict).toBeDefined()
    expect(state.mergeConflict?.conflictedPaths).toEqual(['recipes.txt'])

    state = run(state, 'git checkout --ours recipes.txt')
    state = run(state, 'git add recipes.txt')
    state = run(state, 'git commit -m "Merge price-hike"')

    expect(state.mergeConflict).toBeUndefined()
    const finalTip = state.commits[state.branches['main']]
    expect(finalTip.parents).toEqual([threeWayTip.id, 'c4'])
    expect(finalTip.tree).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\nWeekend brunch\n',
      'recipes.txt': 'Espresso: 18g in, 36g out, 27s\n',
    })
  })
})

describe('gitMergeLesson challenge', () => {
  const challenge = gitMergeLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitMergeLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('starts with a genuine conflict', () => {
    const state = run(challenge.startingState, 'git merge holiday-menu')
    expect(state.mergeConflict?.conflictedPaths).toEqual(['menu.txt'])
  })

  it('is solved by resolving with --theirs and committing', () => {
    let state = run(challenge.startingState, 'git merge holiday-menu')
    state = run(state, 'git checkout --theirs menu.txt')
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Bring in the holiday menu"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved by resolving with --ours', () => {
    let state = run(challenge.startingState, 'git merge holiday-menu')
    state = run(state, 'git checkout --ours menu.txt')
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Keep winter"')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })

  it('stays recoverable via git merge --abort', () => {
    let state = run(challenge.startingState, 'git merge holiday-menu')
    state = run(state, 'git merge --abort')
    expect(state.mergeConflict).toBeUndefined()
    state = run(state, 'git merge holiday-menu')
    state = run(state, 'git checkout --theirs menu.txt')
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Second try"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
