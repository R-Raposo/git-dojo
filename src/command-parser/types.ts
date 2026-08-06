export type ParsedCommand =
  | { type: 'init'; initialBranchName?: string }
  | { type: 'add'; filePaths: string[] }
  | { type: 'restore'; filePaths: string[] }
  | { type: 'commit'; message: string }
  | { type: 'commit-amend'; message?: string }
  | { type: 'status' }
  | { type: 'log' }
  | { type: 'diff' }
  | { type: 'branch'; branchName?: string }
  | { type: 'branch-delete'; branchName: string }
  | { type: 'branch-rename'; oldName: string; newName: string }
  | { type: 'checkout'; target: string; createBranch: boolean }
  | { type: 'checkout-side'; side: 'ours' | 'theirs'; filePaths: string[] }
  | { type: 'merge'; branchName: string }
  | { type: 'merge-abort' }
  | { type: 'remote'; addName?: string }
  | { type: 'clone' }
  | { type: 'fetch' }
  | { type: 'push'; branchName?: string }
  | { type: 'push-delete'; branchName: string }
  | { type: 'pull' }
  | { type: 'tag'; tagName?: string }
  | { type: 'reset'; target: string; mode: 'soft' | 'mixed' | 'hard' }
  | { type: 'revert'; target: string }
  | { type: 'cherry-pick'; target: string }

export type ParseResult =
  | { ok: true; command: ParsedCommand }
  | { ok: false; error: string }

export const SUPPORTED_COMMAND_NAMES = [
  'init',
  'add',
  'restore',
  'commit',
  'status',
  'log',
  'diff',
  'branch',
  'checkout',
  'switch',
  'merge',
  'remote',
  'clone',
  'fetch',
  'push',
  'pull',
  'tag',
  'reset',
  'revert',
  'cherry-pick',
] as const

export type SupportedCommandName = (typeof SUPPORTED_COMMAND_NAMES)[number]
