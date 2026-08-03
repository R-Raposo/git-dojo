import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { diff, status } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitDiffLesson } from './gitDiffLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git diff',
  'git add menu.txt',
  'git diff',
  'git status',
]

describe('gitDiffLesson', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitDiffLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('has no challenge — diff is read-only', () => {
    expect(gitDiffLesson.challenge).toBeUndefined()
  })

  it('starts with exactly one modified file visible to diff', () => {
    const diffs = diff(gitDiffLesson.walkthroughStartingState)
    expect(diffs).toHaveLength(1)
    expect(diffs[0].path).toBe('menu.txt')
    expect(diffs[0].status).toBe('modified')
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitDiffLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitDiffLesson.walkthrough,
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

  it('ends with a clean diff but a staged, uncommitted menu.txt', () => {
    let state = gitDiffLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(diff(state)).toHaveLength(0)
    expect(status(state)['menu.txt']).toBe('staged')
  })
})
