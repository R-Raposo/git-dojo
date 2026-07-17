import { describe, expect, it } from 'vitest'
import { validateWalkthroughStep } from './validateWalkthroughStep'
import type { WalkthroughStep } from '../lesson-content'

describe('validateWalkthroughStep', () => {
  it('matches when the typed command is the sole accepted command', () => {
    const step: WalkthroughStep = {
      narration: 'Turn this folder into a Git repository.',
      accepted: [{ type: 'init' }],
    }
    expect(validateWalkthroughStep(step, { type: 'init' })).toBe(true)
  })

  it('matches a whitelisted equivalent command', () => {
    const step: WalkthroughStep = {
      narration: 'Initialize the repository, optionally naming the default branch.',
      accepted: [{ type: 'init' }, { type: 'init', initialBranchName: 'main' }],
    }
    expect(
      validateWalkthroughStep(step, { type: 'init', initialBranchName: 'main' }),
    ).toBe(true)
  })

  it('does not match a command of a different type', () => {
    const step: WalkthroughStep = {
      narration: 'Stage the readme file.',
      accepted: [{ type: 'add', filePaths: ['readme.md'] }],
    }
    expect(validateWalkthroughStep(step, { type: 'status' })).toBe(false)
  })

  it('does not match when array-valued fields differ in order', () => {
    const step: WalkthroughStep = {
      narration: 'Stage the readme and notes files.',
      accepted: [{ type: 'add', filePaths: ['readme.md', 'notes.md'] }],
    }
    expect(
      validateWalkthroughStep(step, {
        type: 'add',
        filePaths: ['notes.md', 'readme.md'],
      }),
    ).toBe(false)
  })
})
