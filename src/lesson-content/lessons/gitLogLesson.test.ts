import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { log } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitLogLesson } from './gitLogLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git log',
  'git commit -m "Add the specials"',
  'git log',
]

describe('gitLogLesson', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitLogLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('has no challenge — log is read-only', () => {
    expect(gitLogLesson.challenge).toBeUndefined()
  })

  it('starts with exactly two commits of history', () => {
    expect(log(gitLogLesson.walkthroughStartingState)).toHaveLength(2)
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitLogLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitLogLesson.walkthrough,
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

  it('ends with three commits, newest being the walkthrough commit', () => {
    let state = gitLogLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    const entries = log(state)
    expect(entries).toHaveLength(3)
    expect(entries[0].message).toBe('Add the specials')
  })
})
