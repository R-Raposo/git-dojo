import {
  add,
  branch,
  checkout,
  checkoutSide,
  commit,
  diff,
  init,
  isAncestor,
  listBranches,
  log,
  merge,
  mergeAbort,
  restore,
  status,
} from '../git-engine'
import type { Commit, FileDiff, RepoState, StatusMap } from '../git-engine'
import type { ParsedCommand } from './types'

export interface ExecuteResult {
  repoState: RepoState
  output: string[]
}

function resolveBranchLabel(repoState: RepoState): string {
  return repoState.head.type === 'branch' ? repoState.head.branchName : 'detached HEAD'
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
  switch (command.type) {
    case 'init': {
      const nextRepoState = init(repoState, command.initialBranchName)
      return { repoState: nextRepoState, output: ['Initialized empty Git repository'] }
    }
    case 'add': {
      const filePaths = command.filePaths.includes('.')
        ? Object.keys(repoState.workingDirectory)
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
  }
}
