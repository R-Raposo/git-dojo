import { createEmptyRepo } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'
const SPECIALS = "Today's special: cardamom bun\n"

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  stagingArea: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
  workingDirectory: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  workingDirectory: { 'menu.txt': MENU, 'specials.txt': SPECIALS },
}

export const gitCommitLesson: ConceptLesson = {
  id: 'git-commit',
  unitId: 'unit-1a',
  title: 'git commit',
  summary:
    'Take a permanent snapshot of your staged files, with a message saying what changed.',
  commandName: 'commit',
  explainer: {
    explainerText:
      'Staging chooses what goes into the snapshot; `git commit` takes it. A commit is a permanent save point: the staged contents, a message describing them, and a link to the save point before it.',
    metaphorText:
      "A commit is a save point in a game. Once it's written, you can always get back to it — the truck leaves the loading dock, and the shipment is on the record for good.",
  },
  commandReference: [
    {
      syntax: 'git commit -m "<message>"',
      summary: 'Save everything staged as a new commit.',
    },
    {
      syntax: 'git log',
      summary: 'List the commits that led to where you are.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'Two files are already sitting on the dock, staged and ready.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'Ship them — take the snapshot. The message is how future-you finds this save point.',
      command: 'git commit -m "First save"',
      accepted: [{ type: 'commit', message: 'First save' }],
    },
    {
      narration: "It's on the record. See your save point.",
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've staged and shipped a save point with `git commit -m`. Now do the whole loop yourself, from staging through commit.",
    promptText:
      'A fresh repository with two brand-new files: menu.txt and specials.txt. Make your first save point containing both of them — any message you like. Remember: only what you stage goes in.',
    openReferenceSections: ['this-lesson', 'unit-1a'],
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU, 'specials.txt': SPECIALS } },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
