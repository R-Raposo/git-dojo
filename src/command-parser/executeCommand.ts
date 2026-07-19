import { add, commit, diff, init, log, restore, status } from '../git-engine'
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
  }
}
