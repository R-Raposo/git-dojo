import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const MENU_V3 = 'Espresso\nFilter coffee\nFlat white\nCold brew\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const localCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: localCommit },
  branches: { main: localCommit.id },
  stagingArea: { ...localCommit.tree },
  workingDirectory: { ...localCommit.tree },
  remoteTrackingBranches: { 'origin/main': baseCommit.id },
  remotes: {
    origin: {
      commits: { c1: baseCommit },
      branches: { main: baseCommit.id },
    },
  },
}

const challengeSecondCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const challengeThirdCommit: Commit = {
  id: 'c3',
  parents: ['c2'],
  message: 'Add cold brew',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V3 },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: challengeSecondCommit, c3: challengeThirdCommit },
  branches: { main: challengeThirdCommit.id },
  stagingArea: { ...challengeThirdCommit.tree },
  workingDirectory: { ...challengeThirdCommit.tree },
  remoteTrackingBranches: { 'origin/main': baseCommit.id },
  remotes: {
    origin: {
      commits: { c1: baseCommit },
      branches: { main: baseCommit.id },
    },
  },
}

export const gitPushLesson: ConceptLesson = {
  id: 'git-push',
  unitId: 'unit-3',
  title: 'git push',
  summary:
    'Send your local commits to the remote so others can get them.',
  commandName: 'push',
  explainer: {
    explainerText:
      "`git push` sends your local commits to the remote, moving its branch to match yours — the remote learns about work it didn't have. It only succeeds if the remote is a straight ancestor of what you're sending; if it isn't, push is rejected and you fetch or pull first.",
    metaphorText:
      "It's dropping a filled-in ledger page into the shared mailbox for head office to file — as long as nobody else's page is already sitting where yours would go.",
  },
  commandReference: [
    {
      syntax: 'git push',
      summary: "Send your branch's new commits to the remote.",
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'You added a flat white locally. Check the state.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration: 'Ship it to head office.',
      command: 'git push',
      accepted: [{ type: 'push' }],
    },
    {
      narration: 'Push again. Nothing new to send, so nothing happens.',
      command: 'git push',
      accepted: [{ type: 'push' }],
      allowNoOp: true,
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've sent your commits to origin with `git push`, and seen a second push with nothing new do nothing. Now send some of your own.",
    promptText:
      'Two new save points exist only on your laptop. Send them to origin so head office is caught up.',
    startingState: challengeStartingState,
    target: {
      branches: { main: { tree: { 'menu.txt': MENU_V3 } } },
      head: { type: 'branch', branchName: 'main' },
      remoteBranches: { 'origin/main': { tree: { 'menu.txt': MENU_V3 } } },
    },
  },
}
