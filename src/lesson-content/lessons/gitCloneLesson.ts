import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'
const SPECIALS = "Today's special: cardamom bun\n"

const walkthroughFirstCommit: Commit = {
  id: 'origin-c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const walkthroughSecondCommit: Commit = {
  id: 'origin-c2',
  parents: ['origin-c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  remotes: {
    origin: {
      commits: { 'origin-c1': walkthroughFirstCommit, 'origin-c2': walkthroughSecondCommit },
      branches: { main: walkthroughSecondCommit.id },
    },
  },
}

const challengeFirstCommit: Commit = {
  id: 'origin-c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const challengeSecondCommit: Commit = {
  id: 'origin-c2',
  parents: ['origin-c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const challengeThirdCommit: Commit = {
  id: 'origin-c3',
  parents: ['origin-c2'],
  message: "Add today's special",
  timestamp: 3,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES, 'specials.txt': SPECIALS },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  remotes: {
    origin: {
      commits: {
        'origin-c1': challengeFirstCommit,
        'origin-c2': challengeSecondCommit,
        'origin-c3': challengeThirdCommit,
      },
      branches: { main: challengeThirdCommit.id },
    },
  },
}

export const gitCloneLesson: ConceptLesson = {
  id: 'git-clone',
  unitId: 'unit-3',
  title: 'git clone',
  summary:
    'Download a complete copy of a remote repository, history included.',
  commandName: 'clone',
  explainer: {
    explainerText:
      "`git clone` downloads a remote's entire history into a brand-new, empty local repository in a single step: it registers the remote, copies every commit, and checks out its default branch, all at once. It only works into a repository with no commits of its own yet.",
    metaphorText:
      "It's bringing home a full photocopy of head office's ledger for a brand-new desk — every page, in order, ready to keep working from.",
  },
  commandReference: [
    { syntax: 'git clone', summary: "Copy the remote's whole history here." },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: "Clone needs somewhere to clone from — register head office's mailbox first.",
      command: 'git remote add origin https://cafe.example/menu.git',
      accepted: [{ type: 'remote', addName: 'origin' }],
      // The simulated remote's history has to already be seeded in this
      // starting state for the next step's clone to have anything to copy,
      // so this add is mechanically a no-op here — the step exists for the
      // player to practice the command, not to actually register anything.
      allowNoOp: true,
    },
    {
      narration: 'Now copy its whole history.',
      command: 'git clone',
      accepted: [{ type: 'clone' }],
    },
    {
      narration: "Check your ledger. Both of head office's save points are now yours.",
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've registered a remote and used `git clone` to copy its whole history into an empty repository in one step. Do the same thing again, unguided.",
    promptText:
      "head office's mailbox at https://cafe.example/menu.git has three save points, including today's special. Get a full local copy that matches it exactly.",
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES, 'specials.txt': SPECIALS },
        },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
