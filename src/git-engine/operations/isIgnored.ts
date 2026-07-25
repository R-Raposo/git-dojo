// Supported `.gitignore` pattern shapes: exact filename/path match (matched at
// any depth by basename, or the full path), a `*.ext` glob, and a `dir/`
// prefix (matches anything under that directory name at any depth).
// NOT supported: `**` globs, `!`-negation, mid-pattern wildcards other than a
// leading `*.`, `#` comments, leading-slash anchoring, or a bare directory
// name without a trailing slash.

import { resolveHeadTree } from './resolveHead'
import type { FilePath, FileTree, RepoState } from '../types'

const GITIGNORE_PATH = '.gitignore'

function parsePatterns(gitignoreContent: string): string[] {
  return gitignoreContent
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
}

function basename(path: FilePath): string {
  const segments = path.split('/')
  return segments[segments.length - 1]
}

function matchesPattern(path: FilePath, pattern: string): boolean {
  if (pattern.endsWith('/')) {
    const dir = pattern.slice(0, -1)
    const segments = path.split('/')
    return segments.slice(0, -1).includes(dir)
  }
  if (pattern.startsWith('*.')) {
    const extension = pattern.slice(1) // ".ext"
    return basename(path).endsWith(extension)
  }
  return basename(path) === pattern || path === pattern
}

/** Whether `path` is matched by a pattern in the working directory's `.gitignore`, if one exists. `.gitignore` itself is never considered ignored. */
export function isIgnored(repoState: RepoState, path: FilePath): boolean {
  if (path === GITIGNORE_PATH) return false
  const gitignoreContent = repoState.workingDirectory[GITIGNORE_PATH]
  if (gitignoreContent === undefined) return false
  const patterns = parsePatterns(gitignoreContent)
  return patterns.some((pattern) => matchesPattern(path, pattern))
}

/**
 * Whether `path` is both ignored (see `isIgnored`) AND untracked — absent from
 * both the staging area and the resolved HEAD commit tree. This is the
 * shared "safe to auto-skip" predicate: a file that was ever staged or
 * committed (even if a later `.gitignore` pattern would now match it) is
 * never auto-skipped by it, matching `status`'s own untracked/ignored
 * exclusion so the two never disagree about the same file.
 */
export function isIgnoredAndUntracked(repoState: RepoState, path: FilePath): boolean {
  if (!isIgnored(repoState, path)) return false
  if (repoState.stagingArea[path] !== undefined) return false
  const committedTree = resolveHeadTree(repoState)
  return committedTree[path] === undefined
}

/**
 * Given a target tree that is about to wholesale-replace `repoState.workingDirectory`
 * (e.g. a checkout/merge/pull/clone/merge-abort tree swap), returns that tree
 * with any existing working-directory entries carried over that are ignored
 * and not already present in the target tree. Real git preserves
 * ignored/untracked files across a checkout; without this, a wholesale tree
 * replacement would silently delete them.
 */
export function withPreservedIgnoredFiles(repoState: RepoState, targetTree: FileTree): FileTree {
  const preserved: FileTree = { ...targetTree }
  for (const [path, content] of Object.entries(repoState.workingDirectory)) {
    if (!(path in targetTree) && isIgnoredAndUntracked(repoState, path)) {
      preserved[path] = content
    }
  }
  return preserved
}
