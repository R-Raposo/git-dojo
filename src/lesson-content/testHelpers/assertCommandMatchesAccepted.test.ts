import { describe, expect, it } from 'vitest'
import { assertCommandMatchesAccepted } from './assertCommandMatchesAccepted'
import type { WalkthroughStep } from '../types'

describe('assertCommandMatchesAccepted', () => {
  it('passes when command parses to the one accepted entry', () => {
    const step: WalkthroughStep = {
      narration: 'Check the status.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    }
    expect(() => assertCommandMatchesAccepted(step)).not.toThrow()
  })

  it('passes when command matches one of several accepted entries', () => {
    const step: WalkthroughStep = {
      narration: 'Stage everything.',
      command: 'git add .',
      accepted: [
        { type: 'add', filePaths: ['.'] },
        { type: 'add', filePaths: ['menu.txt'] },
      ],
    }
    expect(() => assertCommandMatchesAccepted(step)).not.toThrow()
  })

  it('fails when command parses but matches none of the accepted entries', () => {
    const step: WalkthroughStep = {
      narration: 'Check the status.',
      command: 'git log',
      accepted: [{ type: 'status' }],
    }
    expect(() => assertCommandMatchesAccepted(step)).toThrow()
  })

  it('fails when command is not valid git syntax at all', () => {
    const step: WalkthroughStep = {
      narration: 'Do something.',
      command: 'not a git command',
      accepted: [{ type: 'status' }],
    }
    expect(() => assertCommandMatchesAccepted(step)).toThrow()
  })
})
