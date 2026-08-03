import { describe, expect, it } from 'vitest'
import { advanceWalkthrough } from './advanceWalkthrough'
import { gitInitLesson } from '../lesson-content'
import type { WalkthroughStep } from '../lesson-content'

describe('advanceWalkthrough', () => {
  it('completes a real one-step lesson walkthrough on a matching command', () => {
    const result = advanceWalkthrough(gitInitLesson.walkthrough, 0, { type: 'init' }, true)
    expect(result).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: true })
  })

  it('walks a multi-step sequence: match, mismatch (stays put), then equivalent match to complete', () => {
    const steps: WalkthroughStep[] = [
      { narration: 'Initialize the repo.', command: 'git init', accepted: [{ type: 'init' }] },
      {
        narration: 'Check what changed.',
        command: 'git status',
        accepted: [{ type: 'status' }, { type: 'log' }],
      },
    ]

    const first = advanceWalkthrough(steps, 0, { type: 'init' }, true)
    expect(first).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: false })

    const mismatch = advanceWalkthrough(steps, 1, { type: 'diff' }, false)
    expect(mismatch).toEqual({ outcome: 'mismatch' })

    const second = advanceWalkthrough(steps, 1, { type: 'log' }, false)
    expect(second).toEqual({ outcome: 'matched', nextStepIndex: 2, complete: true })
  })

  it('returns a mismatch when called past the end of an already-complete walkthrough', () => {
    const steps: WalkthroughStep[] = [
      { narration: 'Initialize the repo.', command: 'git init', accepted: [{ type: 'init' }] },
    ]
    expect(advanceWalkthrough(steps, 1, { type: 'status' }, true)).toEqual({
      outcome: 'mismatch',
    })
  })

  it('does not advance a mutating step whose command matched but did nothing (no-op)', () => {
    const steps: WalkthroughStep[] = [
      {
        narration: 'Ship it.',
        command: 'git commit -m "First save"',
        accepted: [{ type: 'commit', message: 'First save' }],
      },
    ]
    // The typed command text matches, but stateChanged=false signals the
    // engine made no change (e.g. nothing was staged to commit).
    const result = advanceWalkthrough(
      steps,
      0,
      { type: 'commit', message: 'First save' },
      false,
    )
    expect(result).toEqual({ outcome: 'mismatch' })
  })

  it('advances a mutating step whose command matched and actually changed state', () => {
    const steps: WalkthroughStep[] = [
      {
        narration: 'Ship it.',
        command: 'git commit -m "First save"',
        accepted: [{ type: 'commit', message: 'First save' }],
      },
    ]
    const result = advanceWalkthrough(
      steps,
      0,
      { type: 'commit', message: 'First save' },
      true,
    )
    expect(result).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: true })
  })

  it('advances a read-only step (status/log/diff) even though state never changes', () => {
    const steps: WalkthroughStep[] = [
      { narration: 'Check status.', command: 'git status', accepted: [{ type: 'status' }] },
    ]
    const result = advanceWalkthrough(steps, 0, { type: 'status' }, false)
    expect(result).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: true })
  })

  it('advances a branch-listing step (no branchName) even though state never changes', () => {
    const steps: WalkthroughStep[] = [
      { narration: 'List branches.', command: 'git branch', accepted: [{ type: 'branch' }] },
    ]
    const result = advanceWalkthrough(steps, 0, { type: 'branch' }, false)
    expect(result).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: true })
  })

  it('does not advance a branch-create step that matched but made no change', () => {
    const steps: WalkthroughStep[] = [
      {
        narration: 'Create a branch.',
        command: 'git branch weekend-menu',
        accepted: [{ type: 'branch', branchName: 'weekend-menu' }],
      },
    ]
    const result = advanceWalkthrough(
      steps,
      0,
      { type: 'branch', branchName: 'weekend-menu' },
      false,
    )
    expect(result).toEqual({ outcome: 'mismatch' })
  })

  it('advances a remote-listing step (no addName) even though state never changes', () => {
    const steps: WalkthroughStep[] = [
      { narration: 'List remotes.', command: 'git remote', accepted: [{ type: 'remote' }] },
    ]
    const result = advanceWalkthrough(steps, 0, { type: 'remote' }, false)
    expect(result).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: true })
  })

  it('advances a tag-listing step (no tagName) even though state never changes', () => {
    const steps: WalkthroughStep[] = [
      { narration: 'List tags.', command: 'git tag', accepted: [{ type: 'tag' }] },
    ]
    const result = advanceWalkthrough(steps, 0, { type: 'tag' }, false)
    expect(result).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: true })
  })

  it('does not advance a tag-create step that matched but made no change', () => {
    const steps: WalkthroughStep[] = [
      {
        narration: 'Tag the release.',
        command: 'git tag v1',
        accepted: [{ type: 'tag', tagName: 'v1' }],
      },
    ]
    const result = advanceWalkthrough(steps, 0, { type: 'tag', tagName: 'v1' }, false)
    expect(result).toEqual({ outcome: 'mismatch' })
  })

  it('advances a no-op mutating step when the step explicitly allows it', () => {
    const steps: WalkthroughStep[] = [
      {
        narration: 'Push again — nothing new to send, so nothing happens.',
        command: 'git push',
        accepted: [{ type: 'push' }],
        allowNoOp: true,
      },
    ]
    const result = advanceWalkthrough(steps, 0, { type: 'push' }, false)
    expect(result).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: true })
  })
})
