import type { ParsedCommand, SupportedCommandName } from '../command-parser'
import type { RepoState } from '../git-engine'

export interface CommandReferenceEntry {
  /** Placeholder syntax without backticks, e.g. `git restore --staged <file>`. */
  syntax: string
  /** One line saying what it does. May contain backtick inline markup. */
  summary: string
}

export interface ConceptLesson {
  id: string
  unitId: string
  title: string
  /** One or two sentences on the lesson's goal, shown under its title on the Learn page. */
  summary?: string
  commandName: SupportedCommandName
  explainer: LessonExplainer
  /**
   * Commands this lesson introduces, shown in the on-demand reference during
   * its own and later challenges. Empty when it teaches no new command.
   */
  commandReference: CommandReferenceEntry[]
  walkthroughStartingState: RepoState
  walkthrough: WalkthroughStep[]
  challenge?: GoalStateChallenge
  /**
   * Set when the walkthrough or challenge requires the player to create or
   * edit a file directly (e.g. authoring a .gitignore) rather than only
   * issuing terminal commands. Defaults to false/absent — most lessons teach
   * exclusively through the Terminal, and `LessonPage` keeps its
   * `FileExplorer` read-only in that case.
   */
  allowsFileEditing?: boolean
}

export interface LessonExplainer {
  explainerText: string
  metaphorText: string
  illustrationKey?: string
}

export interface WalkthroughStep {
  narration: string
  /** The literal command text the player should type for this step, e.g. `git add .`. */
  command: string
  accepted: ParsedCommand[]
  /**
   * Set when this step's whole point is that the accepted command does
   * nothing (e.g. a second `git push` with nothing new to send). Without
   * this, a matching command that made no actual change to the repo is
   * treated as a mismatch rather than progress.
   */
  allowNoOp?: boolean
}

export interface GoalStateChallenge {
  /** Shown once the walkthrough finishes, before the player starts the challenge. */
  walkthroughCompleteText: string
  promptText: string
  /**
   * Command reference sections that start expanded: `'this-lesson'` and/or
   * unit ids. Replaces the default of only this lesson's own commands, so
   * list `'this-lesson'` too. Use it when solving the challenge leans on
   * earlier commands.
   */
  openReferenceSections?: string[]
  startingState: RepoState
  target: TargetStateDescriptor
}

export interface TargetStateDescriptor {
  branches: Record<string, TargetBranchDescriptor>
  head: TargetHeadDescriptor
  stagingArea?: Record<string, string>
  /** Keyed "origin/<branch>": asserts the remote's own branch tip tree. */
  remoteBranches?: Record<string, TargetBranchDescriptor>
  /**
   * Keyed "origin/<branch>": asserts the named branch does NOT exist on that
   * remote. A remote that doesn't exist at all also satisfies this (nothing
   * to delete counts as already deleted).
   */
  deletedRemoteBranches?: string[]
  /** Names that must exist in repoState.remotes; existence only, contents are not checked. */
  remotes?: string[]
  /** Names that must exist in repoState.tags; existence only — which commit it points at is not checked. */
  tags?: string[]
}

export interface TargetBranchDescriptor {
  tree: Record<string, string>
}

export type TargetHeadDescriptor =
  | { type: 'branch'; branchName: string }
  | { type: 'detached' }
