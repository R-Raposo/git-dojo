import { describe, expect, it } from 'vitest'
import { validateWalkthroughStep } from './validateWalkthroughStep'
import type { WalkthroughStep } from '../lesson-content'

describe('validateWalkthroughStep', () => {
  it('matches when the typed command is the sole accepted command', () => {
    const step: WalkthroughStep = {
      narration: 'Turn this folder into a Git repository.',
      command: 'git init',
      accepted: [{ type: 'init' }],
    }
    expect(validateWalkthroughStep(step, { type: 'init' })).toBe(true)
  })

  it('matches a whitelisted equivalent command', () => {
    const step: WalkthroughStep = {
      narration: 'Initialize the repository, optionally naming the default branch.',
      command: 'git init',
      accepted: [{ type: 'init' }, { type: 'init', initialBranchName: 'main' }],
    }
    expect(
      validateWalkthroughStep(step, { type: 'init', initialBranchName: 'main' }),
    ).toBe(true)
  })

  it('does not match a command of a different type', () => {
    const step: WalkthroughStep = {
      narration: 'Stage the readme file.',
      command: 'git add readme.md',
      accepted: [{ type: 'add', filePaths: ['readme.md'] }],
    }
    expect(validateWalkthroughStep(step, { type: 'status' })).toBe(false)
  })

  it('does not match when array-valued fields differ in order', () => {
    const step: WalkthroughStep = {
      narration: 'Stage the readme and notes files.',
      command: 'git add readme.md notes.md',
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

describe('validateWalkthroughStep: commit message is not gated', () => {
  const step: WalkthroughStep = {
    narration: 'Ship it.',
    command: 'git commit -m "First save"',
    accepted: [{ type: 'commit', message: 'First save' }],
  }

  it('matches any commit message, not just the suggested one', () => {
    expect(
      validateWalkthroughStep(step, { type: 'commit', message: 'first save' }),
    ).toBe(true)
    expect(
      validateWalkthroughStep(step, { type: 'commit', message: 'oops' }),
    ).toBe(true)
    expect(
      validateWalkthroughStep(step, { type: 'commit', message: 'anything at all' }),
    ).toBe(true)
  })

  it('still rejects a non-commit command', () => {
    expect(validateWalkthroughStep(step, { type: 'status' })).toBe(false)
  })
})

describe('validateWalkthroughStep: commit-amend message is not gated', () => {
  const step: WalkthroughStep = {
    narration: 'Fix up the last commit.',
    command: 'git commit --amend -m "Reworded"',
    accepted: [{ type: 'commit-amend', message: 'Reworded' }],
  }

  it('matches any amend message, or no message at all', () => {
    expect(
      validateWalkthroughStep(step, { type: 'commit-amend', message: 'reworded' }),
    ).toBe(true)
    expect(
      validateWalkthroughStep(step, { type: 'commit-amend', message: 'anything at all' }),
    ).toBe(true)
    expect(validateWalkthroughStep(step, { type: 'commit-amend' })).toBe(true)
  })

  it('still rejects a non-amend command', () => {
    expect(validateWalkthroughStep(step, { type: 'commit', message: 'Reworded' })).toBe(false)
  })
})

describe('validateWalkthroughStep: restore', () => {
  const step: WalkthroughStep = {
    narration: 'Unstage recipes.txt.',
    command: 'git restore --staged recipes.txt',
    accepted: [{ type: 'restore', filePaths: ['recipes.txt'] }],
  }

  it('accepts a matching restore command', () => {
    expect(
      validateWalkthroughStep(step, { type: 'restore', filePaths: ['recipes.txt'] }),
    ).toBe(true)
  })

  it('rejects a restore naming different files', () => {
    expect(
      validateWalkthroughStep(step, { type: 'restore', filePaths: ['menu.txt'] }),
    ).toBe(false)
  })

  it('rejects an add with the same file paths', () => {
    expect(
      validateWalkthroughStep(step, { type: 'add', filePaths: ['recipes.txt'] }),
    ).toBe(false)
  })
})

describe('validateWalkthroughStep: unit-2 commands', () => {
  it('matches branch/checkout/merge commands on their fields', () => {
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'branch', branchName: 'x' }] },
        { type: 'branch', branchName: 'x' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'branch' }] },
        { type: 'branch', branchName: 'x' },
      ),
    ).toBe(false)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'checkout', target: 'x', createBranch: true }] },
        { type: 'checkout', target: 'x', createBranch: true },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'checkout', target: 'x', createBranch: false }] },
        { type: 'checkout', target: 'x', createBranch: true },
      ),
    ).toBe(false)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'checkout-side', side: 'ours', filePaths: ['a'] }] },
        { type: 'checkout-side', side: 'ours', filePaths: ['a'] },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'merge', branchName: 'x' }] },
        { type: 'merge', branchName: 'x' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'merge-abort' }] },
        { type: 'merge-abort' },
      ),
    ).toBe(true)
  })
})

describe('validateWalkthroughStep: remote commands', () => {
  it('matches remote/push on fields and clone/fetch/pull as singletons', () => {
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'remote', addName: 'origin' }] },
        { type: 'remote', addName: 'origin' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'remote' }] },
        { type: 'remote', addName: 'origin' },
      ),
    ).toBe(false)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'push' }] },
        { type: 'push' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'clone' }] },
        { type: 'clone' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'fetch' }] },
        { type: 'pull' },
      ),
    ).toBe(false)
  })
})

describe('validateWalkthroughStep: tag', () => {
  it('matches tag commands on tagName', () => {
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'tag', tagName: 'v1' }] },
        { type: 'tag', tagName: 'v1' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', command: '', accepted: [{ type: 'tag' }] },
        { type: 'tag', tagName: 'v1' },
      ),
    ).toBe(false)
  })
})

describe('validateWalkthroughStep: reset', () => {
  it('reset case: matches only on same target and mode', () => {
    const step = {
      narration: '',
      command: 'git reset --soft HEAD~1',
      accepted: [{ type: 'reset' as const, target: 'HEAD~1', mode: 'soft' as const }],
    }
    expect(
      validateWalkthroughStep(step, { type: 'reset', target: 'HEAD~1', mode: 'soft' }),
    ).toBe(true)
    expect(
      validateWalkthroughStep(step, { type: 'reset', target: 'HEAD~1', mode: 'mixed' }),
    ).toBe(false)
    expect(
      validateWalkthroughStep(step, { type: 'reset', target: 'HEAD~2', mode: 'soft' }),
    ).toBe(false)
  })
})
