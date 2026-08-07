import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitDetachedHeadLesson } from './gitDetachedHeadLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

// Standing in for the player editing menu.txt in the FileExplorer between
// steps 2 (checkout) and 3 (add) of the walkthrough — checkout always resets
// workingDirectory to the target commit's exact tree, so there is no command
// that produces this edit; it's a direct working-tree mutation.
function jotIdeaOntoMenu(state: RepoState): RepoState {
  return {
    ...state,
    workingDirectory: {
      ...state.workingDirectory,
      'menu.txt': 'Espresso\nFilter coffee\nIdea: oat milk cortado?\n',
    },
  }
}

describe('gitDetachedHeadLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitDetachedHeadLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order, with the file edit spliced in before step 3', () => {
    let state = gitDetachedHeadLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false

    const inputsBeforeEdit = ['git log', 'git checkout c1']
    for (const input of inputsBeforeEdit) {
      const parsed = parseCommand(input)
      if (!parsed.ok) throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitDetachedHeadLesson.walkthrough,
        stepIndex,
        parsed.command,
        nextState !== state,
      )
      state = nextState
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') stepIndex = advance.nextStepIndex
    }

    state = jotIdeaOntoMenu(state)

    const inputsAfterEdit = [
      'git add menu.txt',
      'git commit -m "Jot down an idea"',
      'git branch',
      'git checkout -b rescued-idea',
    ]
    for (const input of inputsAfterEdit) {
      const parsed = parseCommand(input)
      if (!parsed.ok) throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitDetachedHeadLesson.walkthrough,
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

  it('accepts git switch -c as the rescue step too', () => {
    const viaSwitch = parseCommand('git switch -c rescued-idea')
    if (!viaSwitch.ok) throw new Error(viaSwitch.error)
    expect(
      advanceWalkthrough(gitDetachedHeadLesson.walkthrough, 5, viaSwitch.command, true)
        .outcome,
    ).toBe('matched')
  })

  it('ends detached before the rescue, and on a new branch after it', () => {
    let state = run(gitDetachedHeadLesson.walkthroughStartingState, 'git checkout c1')
    expect(state.head).toEqual({ type: 'detached', commitId: 'c1' })
    state = jotIdeaOntoMenu(state)
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Jot down an idea"')
    expect(state.head.type).toBe('detached')
    expect(state.branches['main']).toBe('c3') // untouched by the detached commit
    state = run(state, 'git checkout -b rescued-idea')
    expect(state.head).toEqual({ type: 'branch', branchName: 'rescued-idea' })
    expect(state.workingDirectory).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\nIdea: oat milk cortado?\n',
    })
  })
})

describe('gitDetachedHeadLesson challenge', () => {
  const challenge = gitDetachedHeadLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitDetachedHeadLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by checkout, edit, add, commit, then checkout -b', () => {
    let state = run(challenge.startingState, 'git checkout c1')
    state = jotIdeaOntoMenu(state)
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Jot down an idea"')
    state = run(state, 'git checkout -b rescued-idea')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved if the player never branches off before moving on', () => {
    let state = run(challenge.startingState, 'git checkout c1')
    state = jotIdeaOntoMenu(state)
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Jot down an idea"')
    // still detached — never rescued
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })

  it("is not solved by branching off main's tip instead of the detached commit", () => {
    const state = run(challenge.startingState, 'git checkout -b rescued-idea')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
