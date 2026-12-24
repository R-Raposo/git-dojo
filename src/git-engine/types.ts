export type CommitId = string
export type BranchName = string
export type FilePath = string
export type FileContent = string

/** A snapshot of file contents, keyed by path. Used for commit trees, the working directory, and the staging area. */
export type FileTree = Record<FilePath, FileContent>

export interface Commit {
  id: CommitId
  /** Zero parents for a root commit, one for a normal commit, two or more for a merge commit. */
  parents: CommitId[]
  message: string
  timestamp: number
  tree: FileTree
}

/** Every commit a repo (local or remote) knows about, keyed by id. */
export type CommitMap = Record<CommitId, Commit>

/** Every branch a repo (local or remote) knows about, mapping its name to the commit it points at. */
export type BranchMap = Record<BranchName, CommitId>

/** HEAD points either at a branch (which may not have a commit yet — an "unborn" branch) or, when detached, directly at a commit. */
export type Head =
  | { type: 'branch'; branchName: BranchName }
  | { type: 'detached'; commitId: CommitId }

/** The operation that stopped on a conflict. `pull` counts as a merge. */
export type ConflictOperation = 'merge' | 'cherry-pick' | 'revert'

/** Present only while a conflicted merge, cherry-pick or revert is in progress. */
export interface MergeConflict {
  /** Decides the concluding commit's parents: only a merge joins two histories. */
  operation: ConflictOperation
  theirBranchName: BranchName
  /**
   * The commit whose tree is the "theirs" side. Not always the commit the
   * player named: a revert points at the reverted commit's parent.
   */
  theirCommitId: CommitId
  conflictedPaths: FilePath[]
}

/** Per-file working-tree/staging status. */
export type FileStatus = 'untracked' | 'modified' | 'staged' | 'committed' | 'conflicted'

/** Per-file status for every path known to a repo (working directory, staging area, or last commit). */
export type StatusMap = Record<FilePath, FileStatus>

/** A simulated remote is a second, bare repo instance: it has commits and branches, but no HEAD, working directory, or staging area of its own. */
export interface Remote {
  commits: CommitMap
  branches: BranchMap
}

export interface RepoState {
  commits: CommitMap
  branches: BranchMap
  head: Head
  workingDirectory: FileTree
  stagingArea: FileTree
  remotes: Record<string, Remote>
  /** Remote-tracking refs, keyed like `"origin/main"`, updated by fetch/pull/clone/push without touching local branches. */
  remoteTrackingBranches: Record<string, CommitId>
  /** Set by a conflicted merge, cherry-pick or revert; cleared by the concluding commit or merge --abort. */
  mergeConflict?: MergeConflict
  /** Set to false only for a repo that hasn't run `git init` yet. Absent or true means a real repo. */
  initialized?: boolean
  /** Tag name -> commit id. Absent means no tags exist yet; a separate namespace from branches (real git keeps them separate too). */
  tags?: Record<BranchName, CommitId>
}

export type DiffStatus = 'modified' | 'removed'

export interface FileDiff {
  path: FilePath
  status: DiffStatus
  workingContent: FileContent | undefined
  stagedContent: FileContent
}
