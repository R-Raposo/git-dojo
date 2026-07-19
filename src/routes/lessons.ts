import { gitInitLesson } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'

export const LESSONS: Record<string, ConceptLesson> = {
  'git-init': gitInitLesson,
}
