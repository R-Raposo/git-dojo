import type { RepoState } from '../types'

export interface TagListEntry {
  name: string
  commitId: string
}

export function listTags(repoState: RepoState): TagListEntry[] {
  const tags = repoState.tags ?? {}
  return Object.keys(tags)
    .sort()
    .map((name) => ({ name, commitId: tags[name] }))
}
