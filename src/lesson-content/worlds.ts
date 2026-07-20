import { gitInitLesson } from './lessons/gitInitLesson'
import { gitAddLesson } from './lessons/gitAddLesson'
import { gitCommitLesson } from './lessons/gitCommitLesson'
import { gitStatusLesson } from './lessons/gitStatusLesson'
import { gitLogLesson } from './lessons/gitLogLesson'
import { gitDiffLesson } from './lessons/gitDiffLesson'
import { gitBranchLesson } from './lessons/gitBranchLesson'
import { gitCheckoutLesson } from './lessons/gitCheckoutLesson'
import { gitMergeLesson } from './lessons/gitMergeLesson'
import { gitRemoteLesson } from './lessons/gitRemoteLesson'
import { gitCloneLesson } from './lessons/gitCloneLesson'
import { gitPushLesson } from './lessons/gitPushLesson'
import { gitPullLesson } from './lessons/gitPullLesson'
import { gitFetchLesson } from './lessons/gitFetchLesson'
import type { ConceptLesson } from './types'

export interface World {
  id: string
  title: string
  tagline: string
  lessons: ConceptLesson[]
}

export const WORLDS: World[] = [
  {
    id: 'world-1',
    title: 'Saving Your Work',
    tagline:
      'Turn a folder into a repository and record your first save points.',
    lessons: [
      gitInitLesson,
      gitAddLesson,
      gitCommitLesson,
      gitStatusLesson,
      gitLogLesson,
      gitDiffLesson,
    ],
  },
  {
    id: 'world-2',
    title: 'Branching Out',
    tagline:
      'Work on parallel lines of history and weave them back together.',
    lessons: [gitBranchLesson, gitCheckoutLesson, gitMergeLesson],
  },
  {
    id: 'world-3',
    title: 'Working With Others',
    tagline: 'Share history through remotes: clone, push, pull, and fetch.',
    lessons: [
      gitRemoteLesson,
      gitCloneLesson,
      gitPushLesson,
      gitPullLesson,
      gitFetchLesson,
    ],
  },
]

export function deriveLessons(
  worlds: World[],
): Record<string, ConceptLesson> {
  const lessons: Record<string, ConceptLesson> = {}
  for (const world of worlds) {
    for (const lesson of world.lessons) {
      if (lesson.worldId !== world.id) {
        throw new Error(
          `Lesson "${lesson.id}" declares worldId "${lesson.worldId}" but is listed under world "${world.id}"`,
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

export const LESSONS: Record<string, ConceptLesson> = deriveLessons(WORLDS)
