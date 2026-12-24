import { createEmptyRepo } from '../../git-engine'
import type { ConceptLesson } from '../types'

export const gitInitLesson: ConceptLesson = {
  id: 'git-init',
  unitId: 'unit-1a',
  title: 'git init',
  summary:
    'Turn an ordinary folder into a Git repository, ready to record your first save point.',
  commandName: 'init',
  explainer: {
    explainerText:
      "Before Git can track anything, a folder has to become a repository. git init creates the hidden bookkeeping Git uses to record every future save point.",
    metaphorText:
      "Think of it like adding a save slot to a game that didn't have one before: nothing you've built gets erased, but now there's a place to actually save your progress.",
  },
  commandReference: [
    { syntax: 'git init', summary: 'Turn the current folder into a repository.' },
  ],
  walkthroughStartingState: { ...createEmptyRepo(), initialized: false },
  walkthrough: [
    {
      narration: 'Turn this folder into a Git repository.',
      command: 'git init',
      accepted: [{ type: 'init' }],
    },
  ],
}
