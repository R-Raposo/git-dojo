import { createEmptyRepo } from '../../git-engine'
import type { ConceptLesson } from '../types'

export const gitInitLesson: ConceptLesson = {
  id: 'git-init',
  worldId: 'world-1',
  title: 'git init',
  commandName: 'init',
  explainer: {
    explainerText:
      "Before Git can track anything, a folder has to become a repository. git init creates the hidden bookkeeping Git uses to record every future save point.",
    metaphorText:
      "Think of it like adding a save slot to a game that didn't have one before: nothing you've built gets erased, but now there's a place to actually save your progress.",
  },
  walkthroughStartingState: createEmptyRepo('not-yet-initialized'),
  walkthrough: [
    {
      narration: 'Turn this folder into a Git repository.',
      accepted: [{ type: 'init' }],
    },
  ],
  challenge: {
    promptText:
      "Starting fresh, turn this folder into a real Git repository on your own this time.",
    startingState: createEmptyRepo('not-yet-initialized'),
    target: {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
