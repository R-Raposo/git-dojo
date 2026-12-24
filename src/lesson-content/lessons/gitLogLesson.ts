import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'
const SPECIALS = "Today's special: cardamom bun\n"

const firstCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const secondCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: firstCommit, c2: secondCommit },
  branches: { main: secondCommit.id },
  stagingArea: {
    'menu.txt': MENU,
    'recipes.txt': RECIPES,
    'specials.txt': SPECIALS,
  },
  workingDirectory: {
    'menu.txt': MENU,
    'recipes.txt': RECIPES,
    'specials.txt': SPECIALS,
  },
}

export const gitLogLesson: ConceptLesson = {
  id: 'git-log',
  unitId: 'unit-1b',
  title: 'git log',
  summary:
    'Read back through your save points, newest first, to see what was saved.',
  commandName: 'log',
  explainer: {
    explainerText:
      '`git log` lists your save points, newest first. Each entry is one commit: its identifier and the message that was written when it was saved. It reads history — it never changes anything.',
    metaphorText:
      "It's the shipping ledger: a record of every truck that ever left the dock, in order, with what the shipping note said. Flip it open any time; nothing in the warehouse moves.",
  },
  commandReference: [
    {
      syntax: 'git log',
      summary: 'List the commits that led to where you are.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'This repository already has some history. Open the ledger.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration: "Two save points, newest first. There's a staged change waiting — write a new entry.",
      command: 'git commit -m "Add the specials"',
      accepted: [{ type: 'commit', message: 'Add the specials' }],
    },
    {
      narration: 'Read the ledger again. Three entries now, and the newest one is yours.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
}
