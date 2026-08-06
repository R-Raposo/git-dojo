import type { ParsedCommand } from '../command-parser'
import type { ValidateWalkthroughStep } from './types'

function arraysEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index])
}

function parsedCommandsEqual(a: ParsedCommand, b: ParsedCommand): boolean {
  if (a.type !== b.type) return false
  switch (a.type) {
    case 'init':
      return a.initialBranchName === (b as typeof a).initialBranchName
    case 'add':
    case 'restore':
      return arraysEqual(a.filePaths, (b as typeof a).filePaths)
    case 'commit':
    case 'commit-amend':
      // The message is free-form player input, not something to gate a
      // walkthrough step on — only that a commit (of this shape) happened.
      return true
    case 'status':
    case 'log':
    case 'diff':
      return true
    case 'branch':
      return a.branchName === (b as typeof a).branchName
    case 'branch-delete':
      return a.branchName === (b as typeof a).branchName
    case 'branch-rename': {
      const other = b as typeof a
      return a.oldName === other.oldName && a.newName === other.newName
    }
    case 'checkout': {
      const other = b as typeof a
      return a.target === other.target && a.createBranch === other.createBranch
    }
    case 'checkout-side': {
      const other = b as typeof a
      return a.side === other.side && arraysEqual(a.filePaths, other.filePaths)
    }
    case 'merge':
      return a.branchName === (b as typeof a).branchName
    case 'merge-abort':
      return true
    case 'remote':
      return a.addName === (b as typeof a).addName
    case 'push':
      return a.branchName === (b as typeof a).branchName
    case 'push-delete':
      return a.branchName === (b as typeof a).branchName
    case 'clone':
    case 'fetch':
    case 'pull':
      return true
    case 'tag':
      return a.tagName === (b as typeof a).tagName
    case 'reset': {
      const other = b as typeof a
      return a.target === other.target && a.mode === other.mode
    }
    case 'revert':
      return a.target === (b as typeof a).target
    case 'cherry-pick':
      return a.target === (b as typeof a).target
  }
}

export const validateWalkthroughStep: ValidateWalkthroughStep = (step, typedCommand) => {
  return step.accepted.some((accepted) => parsedCommandsEqual(accepted, typedCommand))
}
