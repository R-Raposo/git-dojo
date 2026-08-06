import {
  add,
  amend,
  branch,
  checkout,
  checkoutSide,
  cherryPick,
  clone,
  commit,
  deleteBranch,
  deleteRemoteBranch,
  diff,
  fetch as fetchOp,
  init,
  isAncestor,
  listBranches,
  listRemotes,
  listTags,
  log,
  merge,
  mergeAbort,
  pull,
  push,
  remoteAdd,
  renameBranch,
  reset,
  restore,
  revert,
  status,
  tag,
} from '../git-engine'
import type { Commit, FileDiff, RepoState, StatusMap } from '../git-engine'
import type { ParsedCommand } from './types'
// Deliberately imported directly, not from '../git-engine': isIgnoredAndUntracked
// and isWorkingTreeClean/resolveRelativeRef are internal helpers (same
// convention as resolveHead) and are not barrel-exported.
import { isIgnoredAndUntracked } from '../git-engine/operations/isIgnored'
import { isWorkingTreeClean } from '../git-engine/operations/isClean'
import { resolveRelativeRef } from '../git-engine/operations/resolveRelativeRef'

export interface ExecuteResult {
  repoState: RepoState
  output: string[]
}

function resolveBranchLabel(repoState: RepoState): string {
  return repoState.head.type === 'branch' ? repoState.head.branchName : 'detached HEAD'
}

/** Real-git-style abbreviated commit id, for terminal output only. */
function shortId(id: string): string {
  return id.slice(0, 7)
}

function formatStatus(statusMap: StatusMap): string[] {
  const entries = Object.entries(statusMap).filter(
    ([, fileStatus]) => fileStatus !== 'committed',
  )
  if (entries.length === 0) return ['nothing to commit, working tree clean']
  return entries.map(([path, fileStatus]) => `${fileStatus}: ${path}`)
}

function formatLog(commits: Commit[]): string[] {
  if (commits.length === 0) return ['no commits yet']
  return commits.flatMap((commitEntry) => [
    `commit ${commitEntry.id}`,
    `    ${commitEntry.message}`,
  ])
}

function formatDiff(diffs: FileDiff[]): string[] {
  if (diffs.length === 0) return ['no changes']
  return diffs.map((fileDiff) =>
    fileDiff.status === 'removed' ? `removed: ${fileDiff.path}` : `modified: ${fileDiff.path}`,
  )
}

export function executeCommand(repoState: RepoState, command: ParsedCommand): ExecuteResult {
  if (repoState.initialized === false && command.type !== 'init') {
    return { repoState, output: ['error: not a git repository — run git init first'] }
  }
  switch (command.type) {
    case 'init': {
      const nextRepoState = init(repoState, command.initialBranchName)
      return { repoState: nextRepoState, output: ['Initialized empty Git repository'] }
    }
    case 'add': {
      const filePaths = command.filePaths.includes('.')
        ? Object.keys(repoState.workingDirectory).filter(
            (path) => !isIgnoredAndUntracked(repoState, path),
          )
        : command.filePaths
      return { repoState: add(repoState, filePaths), output: [] }
    }
    case 'restore': {
      const filePaths = command.filePaths.includes('.')
        ? Object.keys(repoState.stagingArea)
        : command.filePaths
      return { repoState: restore(repoState, filePaths), output: [] }
    }
    case 'commit': {
      const nextRepoState = commit(repoState, command.message)
      if (nextRepoState === repoState) {
        if (repoState.mergeConflict !== undefined) {
          return {
            repoState,
            output: ['error: unresolved conflicts — fix the files and git add them first'],
          }
        }
        return { repoState, output: ['nothing to commit, working tree clean'] }
      }
      return {
        repoState: nextRepoState,
        output: [`[${resolveBranchLabel(nextRepoState)}] ${command.message}`],
      }
    }
    case 'commit-amend': {
      const nextRepoState = amend(repoState, command.message)
      if (nextRepoState === repoState) {
        if (repoState.mergeConflict !== undefined) {
          return {
            repoState,
            output: ['error: unresolved conflicts — fix the files and git add them first'],
          }
        }
        return { repoState, output: ['error: nothing to amend — make a commit first'] }
      }
      const newTipId =
        nextRepoState.head.type === 'detached'
          ? nextRepoState.head.commitId
          : nextRepoState.branches[nextRepoState.head.branchName]
      return {
        repoState: nextRepoState,
        output: [
          `[${resolveBranchLabel(nextRepoState)}] ${nextRepoState.commits[newTipId].message}`,
        ],
      }
    }
    case 'status':
      return { repoState, output: formatStatus(status(repoState)) }
    case 'log':
      return { repoState, output: formatLog(log(repoState)) }
    case 'diff':
      return { repoState, output: formatDiff(diff(repoState)) }
    case 'branch': {
      if (command.branchName === undefined) {
        return {
          repoState,
          output: listBranches(repoState).map(
            (entry) => `${entry.isCurrent ? '*' : ' '} ${entry.name}`,
          ),
        }
      }
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (command.branchName in repoState.branches) {
        return {
          repoState,
          output: [`a branch named '${command.branchName}' already exists`],
        }
      }
      const next = branch(repoState, command.branchName)
      if (next === repoState) {
        return { repoState, output: ['cannot create a branch before the first commit'] }
      }
      return { repoState: next, output: [] }
    }
    case 'branch-delete': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (!(command.branchName in repoState.branches)) {
        return { repoState, output: [`error: branch '${command.branchName}' not found`] }
      }
      if (
        repoState.head.type === 'branch' &&
        repoState.head.branchName === command.branchName
      ) {
        return {
          repoState,
          output: [
            `error: cannot delete branch '${command.branchName}' — it's the branch you're currently on`,
          ],
        }
      }
      return {
        repoState: deleteBranch(repoState, command.branchName),
        output: [`Deleted branch ${command.branchName}`],
      }
    }
    case 'branch-rename': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (!(command.oldName in repoState.branches)) {
        return { repoState, output: [`error: branch '${command.oldName}' not found`] }
      }
      if (command.newName.length === 0) {
        return { repoState, output: ['error: new branch name cannot be empty'] }
      }
      if (command.newName in repoState.branches) {
        return {
          repoState,
          output: [`a branch named '${command.newName}' already exists`],
        }
      }
      return {
        repoState: renameBranch(repoState, command.oldName, command.newName),
        output: [],
      }
    }
    case 'checkout': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (command.createBranch) {
        if (command.target in repoState.branches) {
          return {
            repoState,
            output: [`a branch named '${command.target}' already exists`],
          }
        }
        const created = branch(repoState, command.target)
        if (created === repoState) {
          return { repoState, output: ['cannot create a branch before the first commit'] }
        }
        return {
          repoState: checkout(created, command.target),
          output: [`Switched to a new branch '${command.target}'`],
        }
      }
      if (repoState.head.type === 'branch' && repoState.head.branchName === command.target) {
        return { repoState, output: [`Already on '${command.target}'`] }
      }
      const targetIsBranch = command.target in repoState.branches
      if (!targetIsBranch && !(command.target in repoState.commits)) {
        return {
          repoState,
          output: [`error: '${command.target}' matched no branch or commit`],
        }
      }
      const next = checkout(repoState, command.target)
      if (next === repoState) {
        return {
          repoState,
          output: [
            'error: your local changes would be overwritten — commit them or take them off the dock first',
          ],
        }
      }
      return {
        repoState: next,
        output: [
          targetIsBranch
            ? `Switched to branch '${command.target}'`
            : `HEAD is now at ${command.target}`,
        ],
      }
    }
    case 'checkout-side': {
      if (repoState.mergeConflict === undefined) {
        return {
          repoState,
          output: ['error: --ours/--theirs only make sense during a merge conflict'],
        }
      }
      return {
        repoState: checkoutSide(repoState, command.side, command.filePaths),
        output: [],
      }
    }
    case 'merge': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (repoState.head.type !== 'branch') {
        return { repoState, output: ['error: cannot merge with a detached HEAD'] }
      }
      if (
        !(command.branchName in repoState.branches) &&
        !(command.branchName in repoState.remoteTrackingBranches)
      ) {
        return { repoState, output: [`error: branch '${command.branchName}' not found`] }
      }
      if (command.branchName === repoState.head.branchName) {
        return { repoState, output: ['Already up to date'] }
      }
      const currentBranchName = repoState.head.branchName
      const next = merge(repoState, command.branchName)
      if (next === repoState) {
        const oursId = repoState.branches[currentBranchName]
        if (oursId === undefined) {
          return { repoState, output: ['error: make a commit before merging'] }
        }
        const theirTip =
          repoState.branches[command.branchName] ??
          repoState.remoteTrackingBranches[command.branchName]
        if (theirTip !== undefined && isAncestor(repoState.commits, theirTip, oursId)) {
          return { repoState, output: ['Already up to date'] }
        }
        return {
          repoState,
          output: [
            'error: your local changes would be overwritten — commit them or take them off the dock first',
          ],
        }
      }
      if (next.mergeConflict !== undefined) {
        return {
          repoState: next,
          output: [
            `CONFLICT: both branches changed ${next.mergeConflict.conflictedPaths.join(', ')}`,
            'fix the files, git add them, then git commit to finish the merge (or git merge --abort)',
          ],
        }
      }
      const tip = next.commits[next.branches[currentBranchName]]
      if (tip.parents.length === 2) {
        return { repoState: next, output: [`Merge branch '${command.branchName}'`] }
      }
      return { repoState: next, output: ['Fast-forward'] }
    }
    case 'merge-abort': {
      if (repoState.mergeConflict === undefined) {
        return { repoState, output: ['error: no merge to abort'] }
      }
      return { repoState: mergeAbort(repoState), output: ['Merge aborted'] }
    }
    case 'remote': {
      if (command.addName === undefined) {
        return { repoState, output: listRemotes(repoState) }
      }
      if (command.addName in repoState.remotes) {
        return { repoState, output: [`a remote named '${command.addName}' already exists`] }
      }
      return { repoState: remoteAdd(repoState, command.addName), output: [] }
    }
    case 'clone': {
      if (!('origin' in repoState.remotes)) {
        return { repoState, output: ['error: no remote named origin'] }
      }
      const next = clone(repoState)
      if (next === repoState) {
        if (
          Object.keys(repoState.commits).length > 0 ||
          Object.keys(repoState.branches).length > 0
        ) {
          return {
            repoState,
            output: ['error: this repository already has history — clone into an empty one'],
          }
        }
        return { repoState, output: ['error: origin has nothing to clone'] }
      }
      const label = next.head.type === 'branch' ? next.head.branchName : 'main'
      return { repoState: next, output: ['Cloned from origin', `Switched to branch '${label}'`] }
    }
    case 'fetch': {
      if (!('origin' in repoState.remotes)) {
        return { repoState, output: ['error: no remote named origin'] }
      }
      return {
        repoState: fetchOp(repoState),
        output: ['Fetched from origin — remote-tracking branches updated'],
      }
    }
    case 'push': {
      if (!('origin' in repoState.remotes)) {
        return { repoState, output: ['error: no remote named origin'] }
      }
      const pushBranch =
        command.branchName ??
        (repoState.head.type === 'branch' ? repoState.head.branchName : undefined)
      if (pushBranch === undefined || repoState.branches[pushBranch] === undefined) {
        return { repoState, output: ['error: nothing to push — make a commit first'] }
      }
      const next = push(repoState, pushBranch)
      if (next === repoState) {
        if (repoState.remotes['origin'].branches[pushBranch] === repoState.branches[pushBranch]) {
          return { repoState, output: ['Everything up-to-date'] }
        }
        return {
          repoState,
          output: ["error: rejected — origin has commits you don't have. Fetch (or pull) first"],
        }
      }
      return { repoState: next, output: [`Pushed ${pushBranch} to origin`] }
    }
    case 'push-delete': {
      if (!('origin' in repoState.remotes)) {
        return { repoState, output: ['error: no remote named origin'] }
      }
      if (!(command.branchName in repoState.remotes['origin'].branches)) {
        return {
          repoState,
          output: [`error: remote branch '${command.branchName}' not found on origin`],
        }
      }
      const next = deleteRemoteBranch(repoState, command.branchName)
      return { repoState: next, output: [`Deleted branch ${command.branchName} on origin`] }
    }
    case 'pull': {
      if (!('origin' in repoState.remotes)) {
        return { repoState, output: ['error: no remote named origin'] }
      }
      if (repoState.head.type !== 'branch') {
        return { repoState, output: ['error: cannot pull with a detached HEAD'] }
      }
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      const pullBranch = repoState.head.branchName
      const next = pull(repoState)
      if (!(pullBranch in repoState.remotes['origin'].branches)) {
        return {
          repoState: next,
          output: [`error: origin doesn't know branch '${pullBranch}' yet — push it first`],
        }
      }
      if (next.mergeConflict !== undefined) {
        return {
          repoState: next,
          output: [
            `CONFLICT: both sides changed ${next.mergeConflict.conflictedPaths.join(', ')}`,
            'fix the files, git add them, then git commit to finish the merge (or git merge --abort)',
          ],
        }
      }
      const prevTip = repoState.branches[pullBranch]
      const newTip = next.branches[pullBranch]
      if (newTip === prevTip) {
        const trackingId = next.remoteTrackingBranches[`origin/${pullBranch}`]
        if (
          trackingId !== undefined &&
          prevTip !== undefined &&
          isAncestor(next.commits, trackingId, prevTip)
        ) {
          return { repoState: next, output: ['Already up to date'] }
        }
        return {
          repoState: next,
          output: [
            'error: your local changes would be overwritten — commit them or take them off the dock first',
          ],
        }
      }
      if (next.commits[newTip].parents.length === 2) {
        return { repoState: next, output: [`Merge branch 'origin/${pullBranch}'`] }
      }
      return { repoState: next, output: ['Fast-forward'] }
    }
    case 'tag': {
      if (command.tagName === undefined) {
        const entries = listTags(repoState)
        return {
          repoState,
          output: entries.length === 0 ? ['no tags yet'] : entries.map((entry) => entry.name),
        }
      }
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (repoState.tags !== undefined && command.tagName in repoState.tags) {
        return { repoState, output: [`a tag named '${command.tagName}' already exists`] }
      }
      const next = tag(repoState, command.tagName)
      if (next === repoState) {
        return { repoState, output: ['cannot create a tag before the first commit'] }
      }
      return { repoState: next, output: [] }
    }
    case 'reset': {
      const next = reset(repoState, command.target, command.mode)
      if (next === repoState) {
        if (repoState.mergeConflict !== undefined) {
          return {
            repoState,
            output: ['error: finish the merge first (git commit or git merge --abort)'],
          }
        }
        return { repoState, output: [`error: unknown revision '${command.target}'`] }
      }
      if (command.mode !== 'hard') {
        return { repoState: next, output: [] }
      }
      const newTipId =
        next.head.type === 'detached' ? next.head.commitId : next.branches[next.head.branchName]
      const newTip = next.commits[newTipId]
      return {
        repoState: next,
        output: [`HEAD is now at ${newTip.id} ${newTip.message}`],
      }
    }
    case 'revert': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (!isWorkingTreeClean(repoState)) {
        return {
          repoState,
          output: ['error: cannot revert — commit or restore your changes first'],
        }
      }
      const targetId = resolveRelativeRef(repoState, command.target)
      if (targetId === undefined) {
        return { repoState, output: [`error: unknown revision '${command.target}'`] }
      }
      const targetCommit = repoState.commits[targetId]
      if (targetCommit.parents.length === 0) {
        return {
          repoState,
          output: [`error: cannot revert ${shortId(targetId)} — no parent to revert onto`],
        }
      }
      if (targetCommit.parents.length > 1) {
        return { repoState, output: ['error: reverting a merge commit is not supported'] }
      }
      const next = revert(repoState, command.target)
      if (next.mergeConflict !== undefined) {
        return {
          repoState: next,
          output: [
            `CONFLICT: revert of ${shortId(targetId)} conflicts with changes to ${next.mergeConflict.conflictedPaths.join(', ')}`,
            'Fix the files, git add them, then git commit to conclude the revert.',
          ],
        }
      }
      const newTipId =
        next.head.type === 'detached' ? next.head.commitId : next.branches[next.head.branchName]
      return {
        repoState: next,
        output: [
          `[${resolveBranchLabel(next)} ${shortId(newTipId)}] ${next.commits[newTipId].message}`,
        ],
      }
    }
    case 'cherry-pick': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (!isWorkingTreeClean(repoState)) {
        return {
          repoState,
          output: ['error: cannot cherry-pick — commit or restore your changes first'],
        }
      }
      const targetId = resolveRelativeRef(repoState, command.target)
      if (targetId === undefined) {
        return { repoState, output: [`error: unknown revision '${command.target}'`] }
      }
      const targetCommit = repoState.commits[targetId]
      if (targetCommit.parents.length === 0) {
        return {
          repoState,
          output: [`error: cannot cherry-pick ${shortId(targetId)} — no parent to diff against`],
        }
      }
      if (targetCommit.parents.length > 1) {
        return { repoState, output: ['error: cherry-picking a merge commit is not supported'] }
      }
      const headId =
        repoState.head.type === 'detached'
          ? repoState.head.commitId
          : repoState.branches[repoState.head.branchName]
      if (headId !== undefined && isAncestor(repoState.commits, targetId, headId)) {
        return {
          repoState,
          output: [`error: nothing to cherry-pick — ${command.target} is already part of this branch`],
        }
      }
      const next = cherryPick(repoState, command.target)
      if (next.mergeConflict !== undefined) {
        return {
          repoState: next,
          output: [
            `CONFLICT: cherry-pick of ${shortId(targetId)} conflicts with changes to ${next.mergeConflict.conflictedPaths.join(', ')}`,
            'Fix the files, git add them, then git commit to conclude the cherry-pick (or git merge --abort).',
          ],
        }
      }
      const newTipId =
        next.head.type === 'detached' ? next.head.commitId : next.branches[next.head.branchName]
      return {
        repoState: next,
        output: [
          `[${resolveBranchLabel(next)} ${shortId(newTipId)}] ${next.commits[newTipId].message}`,
        ],
      }
    }
  }
}
