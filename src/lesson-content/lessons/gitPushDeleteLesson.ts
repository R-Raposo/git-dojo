import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const flatWhiteCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: flatWhiteCommit },
  branches: { main: flatWhiteCommit.id, feature: flatWhiteCommit.id },
  stagingArea: { ...flatWhiteCommit.tree },
  workingDirectory: { ...flatWhiteCommit.tree },
  remoteTrackingBranches: {
    'origin/main': flatWhiteCommit.id,
    'origin/feature': flatWhiteCommit.id,
  },
  remotes: {
    origin: {
      commits: { c1: baseCommit, c2: flatWhiteCommit },
      branches: { main: flatWhiteCommit.id, feature: flatWhiteCommit.id },
    },
  },
}

const challengeBaseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const oatMilkCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add oat milk latte',
  timestamp: 2,
  tree: { 'menu.txt': 'Espresso\nFilter coffee\nOat milk latte\n' },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: challengeBaseCommit, c2: oatMilkCommit },
  branches: { main: oatMilkCommit.id, experiment: oatMilkCommit.id },
  stagingArea: { ...oatMilkCommit.tree },
  workingDirectory: { ...oatMilkCommit.tree },
  remoteTrackingBranches: {
    'origin/main': oatMilkCommit.id,
    'origin/experiment': oatMilkCommit.id,
  },
  remotes: {
    origin: {
      commits: { c1: challengeBaseCommit, c2: oatMilkCommit },
      branches: { main: oatMilkCommit.id, experiment: oatMilkCommit.id },
    },
  },
}

export const gitPushDeleteLesson: ConceptLesson = {
  id: 'git-push-delete',
  unitId: 'unit-3',
  title: 'Deleting a remote branch',
  summary:
    'Remove a finished branch from the shared remote without losing any merged work.',
  commandName: 'push',
  explainer: {
    explainerText:
      "`git push origin --delete <branch>` tells the remote to stop keeping its copy of a branch name. It only reaches into the shared mailbox: your own local branch, if you still have one, is untouched, and every commit stays reachable through whatever history already includes it.",
    metaphorText:
      "It's telling head office to take a finished project's label off their filing cabinet — the pages inside (the commits) stay wherever they already got filed, only the label at the front is gone.",
  },
  commandReference: [
    {
      syntax: 'git push origin --delete <branch>',
      summary: 'Delete a branch on the remote.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        "The flat white work on `feature` is already merged into `main`, and both branches are pushed to origin. See what's still hanging around.",
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
    {
      narration: "feature's job is done. Tell origin to drop its copy.",
      command: 'git push origin --delete feature',
      accepted: [{ type: 'push-delete', branchName: 'feature' }],
    },
    {
      narration: 'Clean up your own local copy too, now that both sides agree the branch is gone.',
      command: 'git branch -d feature',
      accepted: [{ type: 'branch-delete', branchName: 'feature' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You deleted origin's copy of `feature` with `git push origin --delete`, then cleaned up your own local copy with `git branch -d`. Now do the same for a different finished branch.",
    promptText:
      "The `experiment` branch's work has landed on `main` and it's pushed to origin. Remove it from the shared remote now that it's done.",
    startingState: challengeStartingState,
    target: {
      branches: { main: { tree: oatMilkCommit.tree } },
      head: { type: 'branch', branchName: 'main' },
      remoteBranches: { 'origin/main': { tree: oatMilkCommit.tree } },
      deletedRemoteBranches: ['origin/experiment'],
    },
  },
}
