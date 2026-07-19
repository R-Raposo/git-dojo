export type ParsedCommand =
  | { type: 'init'; initialBranchName?: string }
  | { type: 'add'; filePaths: string[] }
  | { type: 'restore'; filePaths: string[] }
  | { type: 'commit'; message: string }
  | { type: 'status' }
  | { type: 'log' }
  | { type: 'diff' }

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
] as const

export type SupportedCommandName = (typeof SUPPORTED_COMMAND_NAMES)[number]
