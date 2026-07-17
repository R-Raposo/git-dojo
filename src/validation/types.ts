import type { ParsedCommand } from '../command-parser'
import type { RepoState } from '../git-engine'
import type { TargetStateDescriptor, WalkthroughStep } from '../lesson-content'

export type ValidateWalkthroughStep = (
  step: WalkthroughStep,
  typedCommand: ParsedCommand,
) => boolean

export type ValidateGoalState = (
  repoState: RepoState,
  target: TargetStateDescriptor,
) => boolean
