import { gitInitLesson } from './lessons/gitInitLesson'
import { gitAddLesson } from './lessons/gitAddLesson'
import { gitCommitLesson } from './lessons/gitCommitLesson'
import { gitStatusLesson } from './lessons/gitStatusLesson'
import { gitignoreLesson } from './lessons/gitignoreLesson'
import { gitLogLesson } from './lessons/gitLogLesson'
import { gitDiffLesson } from './lessons/gitDiffLesson'
import { gitCommitAmendLesson } from './lessons/gitCommitAmendLesson'
import { gitTagLesson } from './lessons/gitTagLesson'
import { gitBranchLesson } from './lessons/gitBranchLesson'
import { gitCheckoutLesson } from './lessons/gitCheckoutLesson'
import { gitDetachedHeadLesson } from './lessons/gitDetachedHeadLesson'
import { gitMergeLesson } from './lessons/gitMergeLesson'
import { gitBranchCleanupLesson } from './lessons/gitBranchCleanupLesson'
import { gitRemoteLesson } from './lessons/gitRemoteLesson'
import { gitCloneLesson } from './lessons/gitCloneLesson'
import { gitPushLesson } from './lessons/gitPushLesson'
import { gitPushDeleteLesson } from './lessons/gitPushDeleteLesson'
import { gitPullLesson } from './lessons/gitPullLesson'
import { gitFetchLesson } from './lessons/gitFetchLesson'
import { gitResetLesson } from './lessons/gitResetLesson'
import { gitRevertLesson } from './lessons/gitRevertLesson'
import { gitCherryPickLesson } from './lessons/gitCherryPickLesson'
import type { ConceptLesson } from './types'

export interface Unit {
  id: string
  title: string
  tagline: string
  lessons: ConceptLesson[]
}

export const UNITS: Unit[] = [
  {
    id: 'unit-1a',
    title: 'Saving Your Work',
    tagline:
      'Turn a folder into a repository and record your first save points.',
    lessons: [
      gitInitLesson,
      gitAddLesson,
      gitCommitLesson,
      gitStatusLesson,
      gitignoreLesson,
    ],
  },
  {
    id: 'unit-1b',
    title: 'Working with History',
    tagline: 'Read the record of your save points and fix the ones you got wrong.',
    lessons: [gitLogLesson, gitDiffLesson, gitCommitAmendLesson, gitTagLesson],
  },
  {
    id: 'unit-2',
    title: 'Branching Out',
    tagline:
      'Work on parallel lines of history and weave them back together.',
    lessons: [
      gitBranchLesson,
      gitCheckoutLesson,
      gitDetachedHeadLesson,
      gitMergeLesson,
      gitBranchCleanupLesson,
    ],
  },
  {
    id: 'unit-3',
    title: 'Working With Others',
    tagline: 'Share history through remotes: clone, push, pull, and fetch.',
    lessons: [
      gitRemoteLesson,
      gitCloneLesson,
      gitPushLesson,
      gitPushDeleteLesson,
      gitPullLesson,
      gitFetchLesson,
    ],
  },
  {
    id: 'unit-4',
    title: 'Rewriting History',
    tagline: 'Undo, redo, and reshape commits after the fact.',
    lessons: [gitResetLesson, gitRevertLesson, gitCherryPickLesson],
  },
]

export function deriveLessons(
  units: Unit[],
): Record<string, ConceptLesson> {
  const lessons: Record<string, ConceptLesson> = {}
  for (const unit of units) {
    for (const lesson of unit.lessons) {
      if (lesson.unitId !== unit.id) {
        throw new Error(
          `Lesson "${lesson.id}" declares unitId "${lesson.unitId}" but is listed under unit "${unit.id}"`,
        )
      }
      if (lesson.id in lessons) {
        throw new Error(`Duplicate lesson id "${lesson.id}"`)
      }
      lessons[lesson.id] = lesson
    }
  }
  return lessons
}

export const LESSONS: Record<string, ConceptLesson> = deriveLessons(UNITS)
