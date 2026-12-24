import { createEmptyRepo } from '../../git-engine'
import type { Commit, FileTree, RepoState } from '../../git-engine'

const MENU_V1 = 'Espresso\n'
const MENU_V2 = 'Espresso\nCold brew\n'
const SPECIALS_V1 = 'Pumpkin spice latte\n'

const openCafe: Commit = {
  id: 'wig-1',
  parents: [],
  message: 'Open the café',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const addColdBrew: Commit = {
  id: 'wig-2',
  parents: [openCafe.id],
  message: 'Add cold brew',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const addSeasonalLatte: Commit = {
  id: 'wig-3',
  parents: [openCafe.id],
  message: 'Add seasonal latte',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'specials.txt': SPECIALS_V1 },
}

const mergeSeasonalMenu: Commit = {
  id: 'wig-4',
  parents: [addColdBrew.id, addSeasonalLatte.id],
  message: 'Merge seasonal-menu',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V2, 'specials.txt': SPECIALS_V1 },
}

/** Shows either a plain folder of files or a commit graph. */
type DemoFrame = {
  /** Plain-language explanation of what this frame shows. */
  caption: string
} & ({ files: FileTree } | { repoState: RepoState })

/**
 * A 5-frame sequence illustrating life before git -> commit -> commit -> branch/diverge ->
 * merge, driving the click-through demo in WhatIsGitSection.
 */
export const WHAT_IS_GIT_DEMO_FRAMES: DemoFrame[] = [
  {
    caption: 'Life before git: a new copy for every change. Sound familiar?',
    files: {
      'menu.txt': MENU_V1,
      'menu_v2.txt': MENU_V2,
      'menu_final.txt': MENU_V2,
      'menu_final_REALLY.txt': MENU_V2,
    },
  },
  {
    caption: 'With git, each dot is a commit: a saved snapshot of your files.',
    repoState: {
      ...createEmptyRepo(),
      commits: { [openCafe.id]: openCafe },
      branches: { main: openCafe.id },
      workingDirectory: { ...openCafe.tree },
      stagingArea: { ...openCafe.tree },
    },
  },
  {
    caption:
      'Save again and the history grows. The old version is still there.',
    repoState: {
      ...createEmptyRepo(),
      commits: { [openCafe.id]: openCafe, [addColdBrew.id]: addColdBrew },
      branches: { main: addColdBrew.id },
      workingDirectory: { ...addColdBrew.tree },
      stagingArea: { ...addColdBrew.tree },
    },
  },
  {
    caption:
      "A branch is your own line of work: try ideas, or work alongside others without stepping on each other's toes.",
    repoState: {
      ...createEmptyRepo(),
      commits: {
        [openCafe.id]: openCafe,
        [addColdBrew.id]: addColdBrew,
        [addSeasonalLatte.id]: addSeasonalLatte,
      },
      branches: { main: addColdBrew.id, 'seasonal-menu': addSeasonalLatte.id },
      workingDirectory: { ...addColdBrew.tree },
      stagingArea: { ...addColdBrew.tree },
    },
  },
  {
    caption: 'Happy with it? Merge the branch, and main has both changes.',
    repoState: {
      ...createEmptyRepo(),
      commits: {
        [openCafe.id]: openCafe,
        [addColdBrew.id]: addColdBrew,
        [addSeasonalLatte.id]: addSeasonalLatte,
        [mergeSeasonalMenu.id]: mergeSeasonalMenu,
      },
      branches: {
        main: mergeSeasonalMenu.id,
        'seasonal-menu': addSeasonalLatte.id,
      },
      workingDirectory: { ...mergeSeasonalMenu.tree },
      stagingArea: { ...mergeSeasonalMenu.tree },
    },
  },
]

/**
 * The slice of the graph drawing that holds every frame's labels: from just
 * left of "seasonal-menu" to just right of "Add seasonal latte". Revisit it
 * when changing branch names or commit messages above.
 */
export const WHAT_IS_GIT_GRAPH_WINDOW = { minX: 8, width: 272 }
