import type { ParsedCommand, SupportedCommandName } from '../command-parser'
import type { RepoState } from '../git-engine'

export interface ConceptLesson {
  id: string
  worldId: string
  title: string
  commandName: SupportedCommandName
  explainer: LessonExplainer
  walkthroughStartingState: RepoState
  walkthrough: WalkthroughStep[]
  challenge?: GoalStateChallenge
}

export interface LessonExplainer {
  explainerText: string
  metaphorText: string
  illustrationKey?: string
}

export interface WalkthroughStep {
  narration: string
  accepted: ParsedCommand[]
}

export interface GoalStateChallenge {
  /** Shown once the walkthrough finishes, before the player starts the challenge. */
  walkthroughCompleteText: string
  promptText: string
  startingState: RepoState
  target: TargetStateDescriptor
}

export interface TargetStateDescriptor {
  branches: Record<string, TargetBranchDescriptor>
  head: TargetHeadDescriptor
  stagingArea?: Record<string, string>
  /** Keyed "origin/<branch>": asserts the remote's own branch tip tree. */
  remoteBranches?: Record<string, TargetBranchDescriptor>
}

export interface TargetBranchDescriptor {
  tree: Record<string, string>
}

export type TargetHeadDescriptor =
  | { type: 'branch'; branchName: string }
  | { type: 'detached' }
