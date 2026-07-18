import { describe, expect, it } from 'vitest'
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

  it("targets an initialized repo with HEAD on 'main' and no branches", () => {
    expect(gitInitLesson.challenge.target).toEqual({
      branches: {},
      head: { type: 'branch', branchName: 'main' },
    })
  })

  it('starts from a state that does not already satisfy the target', () => {
    const { startingState } = gitInitLesson.challenge
    const alreadySatisfied =
      Object.keys(startingState.branches).length === 0 &&
      startingState.head.type === 'branch' &&
      startingState.head.branchName === 'main'
    expect(alreadySatisfied).toBe(false)
  })

  it('has a non-empty challenge prompt', () => {
    expect(gitInitLesson.challenge.promptText.length).toBeGreaterThan(0)
  })

  it('has a walkthrough starting state that is not already initialized', () => {
    const { walkthroughStartingState } = gitInitLesson
    expect(walkthroughStartingState.head.type).toBe('branch')
    expect(walkthroughStartingState.branches).toEqual({})
  })
})
