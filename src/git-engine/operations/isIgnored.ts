import type { FilePath, RepoState } from '../types'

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
