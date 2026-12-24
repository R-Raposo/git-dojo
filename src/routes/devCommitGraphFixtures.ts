import { createEmptyRepo } from '../git-engine'
import type { Commit, RepoState } from '../git-engine'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const MENU_V3 = 'Espresso\nFilter coffee\nFlat white\nCold brew\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'
const RECIPES_OURS = 'Espresso: 18g in, 36g out, 27s\n'
const RECIPES_THEIRS = 'Espresso: 20g in, 40g out\n'
const SPECIALS_V1 = 'Pumpkin spice latte\n'
const SPECIALS_V2 = 'Pumpkin spice latte\nGingerbread latte\n'

export interface DevCommitGraphFixture {
  id: string
  title: string
  description: string
  repoState: RepoState
}

const linearC1: Commit = {
  id: 'lin-1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}
const linearC2: Commit = {
  id: 'lin-2',
  parents: ['lin-1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}
const linearC3: Commit = {
  id: 'lin-3',
  parents: ['lin-2'],
  message: 'Add cold brew',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V3 },
}

const twoBranchBase: Commit = {
  id: 'two-1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}
const twoBranchMain: Commit = {
  id: 'two-2',
  parents: ['two-1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}
const twoBranchFeature: Commit = {
  id: 'two-3',
  parents: ['two-1'],
  message: 'Add pumpkin spice latte',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'specials.txt': SPECIALS_V1 },
}

const fanBase: Commit = {
  id: 'fan-1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
}
const fanRecipes: Commit = {
  id: 'fan-2',
  parents: ['fan-1'],
  message: 'Dial in the espresso timing',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_OURS },
}
const fanSpecials: Commit = {
  id: 'fan-3',
  parents: ['fan-1'],
  message: 'Add pumpkin spice latte',
  timestamp: 2,
  tree: {
    'menu.txt': MENU_V1,
    'recipes.txt': RECIPES_V1,
    'specials.txt': SPECIALS_V1,
  },
}
const fanMenu: Commit = {
  id: 'fan-4',
  parents: ['fan-1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES_V1 },
}

const ffBase: Commit = {
  id: 'ff-1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}
const ffAhead: Commit = {
  id: 'ff-2',
  parents: ['ff-1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const mergeBase: Commit = {
  id: 'merge-1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'specials.txt': SPECIALS_V1 },
}
// main's own first-parent lineage between the base and the merge commit —
// deliberately unlabeled by any branch, so lane assignment keeps main
// continuous instead of stranding the merge commit in a lane of its own.
const mergeMainCommit: Commit = {
  id: 'merge-2',
  parents: ['merge-1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2, 'specials.txt': SPECIALS_V1 },
}
const mergeSideBranch: Commit = {
  id: 'merge-3',
  parents: ['merge-1'],
  message: 'Add gingerbread latte',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'specials.txt': SPECIALS_V2 },
}
const mergeCommit: Commit = {
  id: 'merge-4',
  parents: ['merge-2', 'merge-3'],
  message: 'Merge seasonal-specials',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V2, 'specials.txt': SPECIALS_V2 },
}

const conflictBase: Commit = {
  id: 'conf-1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'recipes.txt': RECIPES_V1 },
}
const conflictOurs: Commit = {
  id: 'conf-2',
  parents: ['conf-1'],
  message: 'Dial in the espresso timing',
  timestamp: 2,
  tree: { 'recipes.txt': RECIPES_OURS },
}
const conflictTheirs: Commit = {
  id: 'conf-3',
  parents: ['conf-1'],
  message: 'Bigger doses',
  timestamp: 2,
  tree: { 'recipes.txt': RECIPES_THEIRS },
}
const conflictMarkerText = `<<<<<<< HEAD\n${RECIPES_OURS}=======\n${RECIPES_THEIRS}>>>>>>> price-hike\n`

// main only ever advances directly for its early history (b1-b3); every
// commit after that reaches main exclusively via a release-branch merge.
const releaseFlowB1: Commit = {
  id: 'relflow-b1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}
const releaseFlowB2: Commit = {
  id: 'relflow-b2',
  parents: [releaseFlowB1.id],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}
const releaseFlowB3: Commit = {
  id: 'relflow-b3',
  parents: [releaseFlowB2.id],
  message: 'Write down the house recipes',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES_V1 },
}
const releaseFlowRelease1Commit1: Commit = {
  id: 'relflow-release1-1',
  parents: [releaseFlowB3.id],
  message: 'Start seasonal menu revamp',
  timestamp: 4,
  tree: {
    'menu.txt': MENU_V2,
    'recipes.txt': RECIPES_V1,
    'specials.txt': SPECIALS_V1,
  },
}
const releaseFlowRelease1Commit2: Commit = {
  id: 'relflow-release1-2',
  parents: [releaseFlowRelease1Commit1.id],
  message: 'Add gingerbread latte',
  timestamp: 5,
  tree: {
    'menu.txt': MENU_V2,
    'recipes.txt': RECIPES_V1,
    'specials.txt': SPECIALS_V2,
  },
}
const releaseFlowRelease1Commit3: Commit = {
  id: 'relflow-release1-3',
  parents: [releaseFlowRelease1Commit2.id],
  message: 'Add cold brew',
  timestamp: 6,
  tree: {
    'menu.txt': MENU_V3,
    'recipes.txt': RECIPES_V1,
    'specials.txt': SPECIALS_V2,
  },
}
const releaseFlowMerge1: Commit = {
  id: 'relflow-merge1',
  parents: [releaseFlowB3.id, releaseFlowRelease1Commit3.id],
  message: 'Merge release-1 into main',
  timestamp: 7,
  tree: {
    'menu.txt': MENU_V3,
    'recipes.txt': RECIPES_V1,
    'specials.txt': SPECIALS_V2,
  },
}
const releaseFlowRelease2Commit1: Commit = {
  id: 'relflow-release2-1',
  parents: [releaseFlowMerge1.id],
  message: 'Dial in the espresso timing',
  timestamp: 8,
  tree: {
    'menu.txt': MENU_V3,
    'recipes.txt': RECIPES_OURS,
    'specials.txt': SPECIALS_V2,
  },
}
const releaseFlowRelease2Commit2: Commit = {
  id: 'relflow-release2-2',
  parents: [releaseFlowRelease2Commit1.id],
  message: 'Bigger espresso doses',
  timestamp: 9,
  tree: {
    'menu.txt': MENU_V3,
    'recipes.txt': RECIPES_THEIRS,
    'specials.txt': SPECIALS_V2,
  },
}
const releaseFlowRelease2Commit3: Commit = {
  id: 'relflow-release2-3',
  parents: [releaseFlowRelease2Commit2.id],
  message: 'Finalize recipe card',
  timestamp: 10,
  tree: {
    'menu.txt': MENU_V3,
    'recipes.txt': RECIPES_THEIRS,
    'specials.txt': SPECIALS_V2,
  },
}
const releaseFlowMerge2: Commit = {
  id: 'relflow-merge2',
  parents: [releaseFlowMerge1.id, releaseFlowRelease2Commit3.id],
  message: 'Merge release-2 into main',
  timestamp: 11,
  tree: {
    'menu.txt': MENU_V3,
    'recipes.txt': RECIPES_THEIRS,
    'specials.txt': SPECIALS_V2,
  },
}

const remoteShared: Commit = {
  id: 'rem-1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

export const DEV_COMMIT_GRAPH_FIXTURES: DevCommitGraphFixture[] = [
  {
    id: 'empty',
    title: 'Empty repo',
    description: 'No commits.',
    repoState: createEmptyRepo(),
  },
  {
    id: 'linear',
    title: 'Linear history',
    description: 'Single lane, several sequential commits.',
    repoState: {
      ...createEmptyRepo(),
      commits: {
        [linearC1.id]: linearC1,
        [linearC2.id]: linearC2,
        [linearC3.id]: linearC3,
      },
      branches: { main: linearC3.id },
      workingDirectory: { ...linearC3.tree },
      stagingArea: { ...linearC3.tree },
    },
  },
  {
    id: 'two-branches-same-depth',
    title: 'Two branches diverging at the same depth',
    description: "Minimal reproduction of issue #35's overlap bug.",
    repoState: {
      ...createEmptyRepo(),
      commits: {
        [twoBranchBase.id]: twoBranchBase,
        [twoBranchMain.id]: twoBranchMain,
        [twoBranchFeature.id]: twoBranchFeature,
      },
      branches: {
        main: twoBranchMain.id,
        'pumpkin-spice': twoBranchFeature.id,
      },
      workingDirectory: { ...twoBranchMain.tree },
      stagingArea: { ...twoBranchMain.tree },
    },
  },
  {
    id: 'three-plus-branches-same-depth',
    title: 'Three+ branches diverging at the same depth',
    description: "Issue #35's actual reported scenario.",
    repoState: {
      ...createEmptyRepo(),
      commits: {
        [fanBase.id]: fanBase,
        [fanRecipes.id]: fanRecipes,
        [fanSpecials.id]: fanSpecials,
        [fanMenu.id]: fanMenu,
      },
      branches: {
        main: fanBase.id,
        'recipes-update': fanRecipes.id,
        'seasonal-specials': fanSpecials.id,
        'menu-update': fanMenu.id,
      },
      workingDirectory: { ...fanBase.tree },
      stagingArea: { ...fanBase.tree },
    },
  },
  {
    id: 'fast-forwardable',
    title: 'Fast-forwardable branch',
    description: 'A branch strictly ahead of main, no divergence.',
    repoState: {
      ...createEmptyRepo(),
      commits: { [ffBase.id]: ffBase, [ffAhead.id]: ffAhead },
      branches: { main: ffBase.id, 'flat-white': ffAhead.id },
      workingDirectory: { ...ffBase.tree },
      stagingArea: { ...ffBase.tree },
    },
  },
  {
    id: 'completed-merge',
    title: 'Completed three-way merge',
    description:
      'A merge commit with two parents, both source branches visible.',
    repoState: {
      ...createEmptyRepo(),
      commits: {
        [mergeBase.id]: mergeBase,
        [mergeMainCommit.id]: mergeMainCommit,
        [mergeSideBranch.id]: mergeSideBranch,
        [mergeCommit.id]: mergeCommit,
      },
      branches: {
        main: mergeCommit.id,
        'seasonal-specials': mergeSideBranch.id,
      },
      workingDirectory: { ...mergeCommit.tree },
      stagingArea: { ...mergeCommit.tree },
    },
  },
  {
    id: 'merge-conflict-in-progress',
    title: 'Merge conflict in progress',
    description: "Mirrors the git-merge lesson's conflict walkthrough state.",
    repoState: {
      ...createEmptyRepo(),
      commits: {
        [conflictBase.id]: conflictBase,
        [conflictOurs.id]: conflictOurs,
        [conflictTheirs.id]: conflictTheirs,
      },
      branches: { main: conflictOurs.id, 'price-hike': conflictTheirs.id },
      workingDirectory: { 'recipes.txt': conflictMarkerText },
      stagingArea: {},
      mergeConflict: {
        operation: 'merge',
        theirBranchName: 'price-hike',
        theirCommitId: conflictTheirs.id,
        conflictedPaths: ['recipes.txt'],
      },
    },
  },
  {
    id: 'main-advances-only-via-release-merges',
    title: 'Main advances only via release-branch merges',
    description:
      'main has its own early history, then only ever moves forward by merging in a succession of long-running release branches.',
    repoState: {
      ...createEmptyRepo(),
      commits: {
        [releaseFlowB1.id]: releaseFlowB1,
        [releaseFlowB2.id]: releaseFlowB2,
        [releaseFlowB3.id]: releaseFlowB3,
        [releaseFlowRelease1Commit1.id]: releaseFlowRelease1Commit1,
        [releaseFlowRelease1Commit2.id]: releaseFlowRelease1Commit2,
        [releaseFlowRelease1Commit3.id]: releaseFlowRelease1Commit3,
        [releaseFlowMerge1.id]: releaseFlowMerge1,
        [releaseFlowRelease2Commit1.id]: releaseFlowRelease2Commit1,
        [releaseFlowRelease2Commit2.id]: releaseFlowRelease2Commit2,
        [releaseFlowRelease2Commit3.id]: releaseFlowRelease2Commit3,
        [releaseFlowMerge2.id]: releaseFlowMerge2,
      },
      branches: {
        main: releaseFlowMerge2.id,
        'release-1': releaseFlowRelease1Commit3.id,
        'release-2': releaseFlowRelease2Commit3.id,
      },
      workingDirectory: { ...releaseFlowMerge2.tree },
      stagingArea: { ...releaseFlowMerge2.tree },
    },
  },
  {
    id: 'remote-tracking-shared-commit',
    title: 'Remote-tracking branch sharing a commit with local HEAD',
    description:
      'origin/main and local main/HEAD labels stacked on the same commit.',
    repoState: {
      ...createEmptyRepo(),
      commits: { [remoteShared.id]: remoteShared },
      branches: { main: remoteShared.id },
      workingDirectory: { ...remoteShared.tree },
      stagingArea: { ...remoteShared.tree },
      remoteTrackingBranches: { 'origin/main': remoteShared.id },
      remotes: {
        origin: {
          commits: { [remoteShared.id]: remoteShared },
          branches: { main: remoteShared.id },
        },
      },
    },
  },
]
