import { describe, expect, it } from 'vitest'
import { advanceWalkthrough } from './advanceWalkthrough'
import { gitInitLesson } from '../lesson-content'
import type { WalkthroughStep } from '../lesson-content'

describe('advanceWalkthrough', () => {
  it('completes a real one-step lesson walkthrough on a matching command', () => {
    const result = advanceWalkthrough(gitInitLesson.walkthrough, 0, { type: 'init' })
    expect(result).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: true })
  })

  it('walks a multi-step sequence: match, mismatch (stays put), then equivalent match to complete', () => {
    const steps: WalkthroughStep[] = [
      { narration: 'Initialize the repo.', accepted: [{ type: 'init' }] },
      {
        narration: 'Check what changed.',
        accepted: [{ type: 'status' }, { type: 'log' }],
      },
    ]

    const first = advanceWalkthrough(steps, 0, { type: 'init' })
    expect(first).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: false })

    const mismatch = advanceWalkthrough(steps, 1, { type: 'diff' })
    expect(mismatch).toEqual({ outcome: 'mismatch' })

    const second = advanceWalkthrough(steps, 1, { type: 'log' })
    expect(second).toEqual({ outcome: 'matched', nextStepIndex: 2, complete: true })
  })

  it('returns a mismatch when called past the end of an already-complete walkthrough', () => {
    const steps: WalkthroughStep[] = [
      { narration: 'Initialize the repo.', accepted: [{ type: 'init' }] },
    ]
    expect(advanceWalkthrough(steps, 1, { type: 'status' })).toEqual({
      outcome: 'mismatch',
    })
  })
})
