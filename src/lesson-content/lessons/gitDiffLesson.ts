import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'

const baselineCommit: Commit = {
  id: 'baseline',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: { ...baselineCommit.tree },
  workingDirectory: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES },
}

export const gitDiffLesson: ConceptLesson = {
  id: 'git-diff',
  unitId: 'unit-1b',
  title: 'git diff',
  summary:
    'See what changed inside your files before you stage them.',
  commandName: 'diff',
  explainer: {
    explainerText:
      '`git status` tells you which files changed; `git diff` shows what changed inside them — the difference between your working directory and the staging area. Like status, it only reads: nothing moves.',
    metaphorText:
      "It's holding the box up against the packing list: before anything goes on the dock, you compare what's in your hands with what the list says — and spot every difference.",
  },
  commandReference: [
    { syntax: 'git diff', summary: "Show changes you haven't staged yet." },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: "You've edited the menu since it was last staged. See the difference.",
      command: 'git diff',
      accepted: [{ type: 'diff' }],
    },
    {
      narration: 'menu.txt differs from what is on the dock. Happy with the change? Stage it.',
      command: 'git add menu.txt',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Compare again. No differences: the workshop matches the dock.',
      command: 'git diff',
      accepted: [{ type: 'diff' }],
    },
    {
      narration:
        "Careful, though — a clean diff doesn't mean saved. menu.txt is staged, still waiting for a commit.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
  ],
}
