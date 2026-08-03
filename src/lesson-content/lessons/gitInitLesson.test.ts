import { describe, expect, it } from 'vitest'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitInitLesson } from './gitInitLesson'

describe('gitInitLesson', () => {
  it('has non-empty explainer and metaphor text', () => {
    expect(gitInitLesson.explainer.explainerText.length).toBeGreaterThan(0)
    expect(gitInitLesson.explainer.metaphorText.length).toBeGreaterThan(0)
  })

  it('has a walkthrough with at least one step, each with at least one accepted command', () => {
    expect(gitInitLesson.walkthrough.length).toBeGreaterThan(0)
    for (const step of gitInitLesson.walkthrough) {
      expect(step.accepted.length).toBeGreaterThan(0)
    }
  })

  it('has a command field on every walkthrough step that matches one of its accepted commands', () => {
    for (const step of gitInitLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('has a walkthrough starting state that is not already initialized', () => {
    const { walkthroughStartingState } = gitInitLesson
    expect(walkthroughStartingState.head.type).toBe('branch')
    expect(walkthroughStartingState.branches).toEqual({})
    expect(walkthroughStartingState.initialized).toBe(false)
  })

  it('has no challenge — the walkthrough is the whole lesson', () => {
    expect(gitInitLesson.challenge).toBeUndefined()
  })
})
