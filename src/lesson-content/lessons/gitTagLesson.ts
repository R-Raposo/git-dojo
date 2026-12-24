import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const MENU_V3 = 'Espresso\nFilter coffee\nFlat white\nOat milk latte\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'

const openCommit: Commit = {
  id: 'open-commit',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const recipesCommit: Commit = {
  id: 'recipes-commit',
  parents: ['open-commit'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES },
}

const launchCommit: Commit = {
  id: 'launch-commit',
  parents: ['recipes-commit'],
  message: 'Finalize weekend menu for launch',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    [openCommit.id]: openCommit,
    [recipesCommit.id]: recipesCommit,
    [launchCommit.id]: launchCommit,
  },
  branches: { main: launchCommit.id },
  stagingArea: { ...launchCommit.tree },
  workingDirectory: { 'menu.txt': MENU_V3, 'recipes.txt': RECIPES },
}

const releaseCommit: Commit = {
  id: 'release-commit',
  parents: [],
  message: 'Finalize weekend menu for launch',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [releaseCommit.id]: releaseCommit },
  branches: { main: releaseCommit.id },
  stagingArea: { ...releaseCommit.tree },
  workingDirectory: { ...releaseCommit.tree },
}

export const gitTagLesson: ConceptLesson = {
  id: 'git-tag',
  unitId: 'unit-1b',
  title: 'git tag',
  summary:
    'Pin a fixed name like v1.0 to a commit, so you can always find that version again.',
  commandName: 'tag',
  explainer: {
    explainerText:
      'A tag is a name for one specific commit — a fixed label, not a moving pointer. `git tag <name>` marks whatever commit HEAD is on right now. Unlike a branch, nothing ever commits onto a tag: once placed, it always names that same save point, no matter how much further work happens on any branch.',
    metaphorText:
      "A branch is a bookmark that travels with you, sliding forward one page at a time as you write. A tag is a sticky note on one specific page — 'the version we shipped.' You can keep writing past it; the sticky note stays right where you put it.",
  },
  commandReference: [
    { syntax: 'git tag', summary: 'List all tags.' },
    {
      syntax: 'git tag <name>',
      summary: 'Put a permanent label on the current commit.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'Three save points so far, and the last one is ready to ship. Check the ledger.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        'Mark this exact save point as the v1.0 release, separate from `main` — a fixed label, not a name that keeps up with new work.',
      command: 'git tag v1.0',
      accepted: [{ type: 'tag', tagName: 'v1.0' }],
    },
    {
      narration: 'Work keeps going after a release. Stage the next change.',
      command: 'git add menu.txt',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Commit it. `main` moves to this new save point — `v1.0` does not follow.',
      command: 'git commit -m "Add oat milk latte"',
      accepted: [{ type: 'commit', message: 'Add oat milk latte' }],
    },
    {
      narration:
        'Check the ledger again: `main` is ahead by one, and `v1.0` still names the release commit, exactly where you left it.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You marked a save point with `git tag` and watched `main` move past it while the tag itself stayed put. Now do it yourself.",
    promptText: 'Mark the current commit as a release checkpoint named v1.0 before continuing work.',
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES } },
      },
      head: { type: 'branch', branchName: 'main' },
      tags: ['v1.0'],
    },
  },
}
