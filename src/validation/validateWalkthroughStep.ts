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
      return a.message === (b as typeof a).message
    case 'status':
    case 'log':
    case 'diff':
      return true
  }
}

export const validateWalkthroughStep: ValidateWalkthroughStep = (step, typedCommand) => {
  return step.accepted.some((accepted) => parsedCommandsEqual(accepted, typedCommand))
}
