import type { FileTree } from '../git-engine'
import type { ValidateGoalState } from './types'

function treesEqual(actual: FileTree, expected: FileTree): boolean {
  const actualKeys = Object.keys(actual)
  const expectedKeys = Object.keys(expected)
  if (actualKeys.length !== expectedKeys.length) return false
  return expectedKeys.every((path) => actual[path] === expected[path])
}

export const validateGoalState: ValidateGoalState = (repoState, target) => {
  for (const [branchName, descriptor] of Object.entries(target.branches)) {
    const commitId = repoState.branches[branchName]
    if (commitId === undefined) return false
    const commit = repoState.commits[commitId]
    if (commit === undefined) return false
    if (!treesEqual(commit.tree, descriptor.tree)) return false
  }

  if (target.head.type === 'detached') {
    if (repoState.head.type !== 'detached') return false
  } else {
    if (repoState.head.type !== 'branch') return false
    if (repoState.head.branchName !== target.head.branchName) return false
  }

  if (
    target.stagingArea !== undefined &&
    !treesEqual(repoState.stagingArea, target.stagingArea)
  ) {
    return false
  }

  if (target.remoteBranches !== undefined) {
    for (const [key, descriptor] of Object.entries(target.remoteBranches)) {
      const slashIndex = key.indexOf('/')
      if (slashIndex === -1) return false
      const remote = repoState.remotes[key.slice(0, slashIndex)]
      if (remote === undefined) return false
      const commitId = remote.branches[key.slice(slashIndex + 1)]
      if (commitId === undefined) return false
      const remoteCommit = remote.commits[commitId]
      if (remoteCommit === undefined) return false
      if (!treesEqual(remoteCommit.tree, descriptor.tree)) return false
    }
  }

  if (target.deletedRemoteBranches !== undefined) {
    for (const key of target.deletedRemoteBranches) {
      const slashIndex = key.indexOf('/')
      if (slashIndex === -1) return false
      const remote = repoState.remotes[key.slice(0, slashIndex)]
      if (remote === undefined) continue
      if (key.slice(slashIndex + 1) in remote.branches) return false
    }
  }

  if (target.remotes !== undefined) {
    for (const name of target.remotes) {
      if (repoState.remotes[name] === undefined) return false
    }
  }

  if (target.tags !== undefined) {
    const tags = repoState.tags ?? {}
    for (const name of target.tags) {
      if (tags[name] === undefined) return false
    }
  }

  return true
}
