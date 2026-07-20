import { status } from './status'
import type { RepoState } from '../types'

/** True when every known path is committed (working == staged == HEAD tree). */
export function isWorkingTreeClean(repoState: RepoState): boolean {
  return Object.values(status(repoState)).every(
    (fileStatus) => fileStatus === 'committed',
  )
}
