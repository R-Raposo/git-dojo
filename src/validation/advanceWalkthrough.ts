import type { ParsedCommand } from '../command-parser'
import type { WalkthroughStep } from '../lesson-content'
import { validateWalkthroughStep } from './validateWalkthroughStep'

export type WalkthroughAdvanceResult =
  | { outcome: 'matched'; nextStepIndex: number; complete: boolean }
  | { outcome: 'mismatch' }

function isQueryCommand(command: ParsedCommand): boolean {
  switch (command.type) {
    case 'status':
    case 'log':
    case 'diff':
      return true
    case 'branch':
      return command.branchName === undefined
    case 'remote':
      return command.addName === undefined
    case 'tag':
      return command.tagName === undefined
    default:
      return false
  }
}

export function advanceWalkthrough(
  steps: WalkthroughStep[],
  currentStepIndex: number,
  typedCommand: ParsedCommand,
  stateChanged: boolean,
): WalkthroughAdvanceResult {
  const step = steps[currentStepIndex]
  if (step === undefined || !validateWalkthroughStep(step, typedCommand)) {
    return { outcome: 'mismatch' }
  }
  if (!stateChanged && !isQueryCommand(typedCommand) && !step.allowNoOp) {
    return { outcome: 'mismatch' }
  }
  const nextStepIndex = currentStepIndex + 1
  return { outcome: 'matched', nextStepIndex, complete: nextStepIndex === steps.length }
}
