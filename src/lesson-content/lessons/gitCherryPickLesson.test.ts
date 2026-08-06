import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitCherryPickLesson } from './gitCherryPickLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git checkout weekend-menu',
  'git log',
  'git checkout main',
  'git cherry-pick w1',
  'git log',
]

describe('gitCherryPickLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitCherryPickLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitCherryPickLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitCherryPickLesson.walkthrough,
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

  it('ends with the brunch special on main but the unfinished soup WIP left on weekend-menu', () => {
    let state = gitCherryPickLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.head).toEqual({ type: 'branch', branchName: 'main' })
    const mainTip = state.commits[state.branches['main']]
    expect(mainTip.message).toBe('Add weekend brunch special')
    expect(mainTip.tree['specials.txt']).toBe('Weekend Brunch Special: Avocado Toast\n')
    // weekend-menu's own tip is untouched.
    expect(state.branches['weekend-menu']).toBe('w2')
    expect(state.commits['w2'].tree['specials.txt']).toBe(
      'Weekend Brunch Special: Avocado Toast\nTBD: seasonal soup\n',
    )
  })

  it('does not require file editing', () => {
    expect(gitCherryPickLesson.allowsFileEditing).toBeUndefined()
  })
})

describe('gitCherryPickLesson challenge', () => {
  const challenge = gitCherryPickLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitCherryPickLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by checking out main and cherry-picking the hotfix', () => {
    let state = run(challenge.startingState, 'git checkout main')
    state = run(state, 'git cherry-pick e1')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is solved by cherry-picking directly from main without an explicit checkout', () => {
    // startingState's HEAD is already on main per its own repoState.
    const state = run(challenge.startingState, 'git cherry-pick e1')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
