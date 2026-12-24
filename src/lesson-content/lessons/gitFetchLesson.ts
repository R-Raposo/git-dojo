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

const remoteCommit: Commit = {
  id: 'r2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit },
  branches: { main: baseCommit.id },
  stagingArea: { ...baseCommit.tree },
  workingDirectory: { ...baseCommit.tree },
  remoteTrackingBranches: { 'origin/main': baseCommit.id },
  remotes: {
    origin: {
      commits: { c1: baseCommit, r2: remoteCommit },
      branches: { main: remoteCommit.id },
    },
  },
}

const challengeRemoteSecondCommit: Commit = {
  id: 'r2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const challengeRemoteThirdCommit: Commit = {
  id: 'r3',
  parents: ['r2'],
  message: 'Add cold brew',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V3 },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit },
  branches: { main: baseCommit.id },
  stagingArea: { ...baseCommit.tree },
  workingDirectory: { ...baseCommit.tree },
  remoteTrackingBranches: { 'origin/main': baseCommit.id },
  remotes: {
    origin: {
      commits: { c1: baseCommit, r2: challengeRemoteSecondCommit, r3: challengeRemoteThirdCommit },
      branches: { main: challengeRemoteThirdCommit.id },
    },
  },
}

export const gitFetchLesson: ConceptLesson = {
  id: 'git-fetch',
  unitId: 'unit-3',
  title: 'git fetch',
  summary:
    'See what is new on the remote before deciding whether to merge it into your branch.',
  commandName: 'fetch',
  explainer: {
    explainerText:
      "`git fetch` downloads what's new on the remote without touching your branches or working directory at all — it only updates the remote-tracking bookmark (origin/main), a record of where origin was as of your last look. You inspect it, then decide: `git merge origin/main` to bring it in, or `git pull`, which does both steps for you.",
    metaphorText:
      "It's peeking in the mailbox without taking anything out yet: you now know what's there, but your own desk hasn't changed.",
  },
  commandReference: [
    {
      syntax: 'git fetch',
      summary: "Download the remote's news without merging it.",
    },
    {
      syntax: 'git merge origin/main',
      summary: 'Merge what you fetched into your branch.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'Head office added something. Check it out.',
      command: 'git fetch',
      accepted: [{ type: 'fetch' }],
    },
    {
      narration: 'Look at your history. Still just your own save point: fetch never merges anything.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration: 'Now bring it in on purpose. (`git pull` would have done both steps in one command.)',
      command: 'git merge origin/main',
      accepted: [{ type: 'merge', branchName: 'origin/main' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've seen `git fetch` update the remote-tracking bookmark without touching your own branch, and `git merge origin/main` bring it in on purpose afterward. Try the look-first half on your own.",
    promptText:
      "Head office has moved ahead by two save points. Look, but don't bring anything in yet — fetch only, and leave your branch exactly where it is.",
    startingState: challengeStartingState,
    target: {
      branches: { main: { tree: { 'menu.txt': MENU } } },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
