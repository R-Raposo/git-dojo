import { tokenize } from './tokenize'
import type { ParseResult, SupportedCommandName } from './types'
import { SUPPORTED_COMMAND_NAMES } from './types'

const ALL_SUPPORTED_COMMANDS = new Set<SupportedCommandName>(SUPPORTED_COMMAND_NAMES)

function isKnownCommandName(name: string): name is SupportedCommandName {
  return (SUPPORTED_COMMAND_NAMES as readonly string[]).includes(name)
}

function parseInit(args: string[]): ParseResult {
  if (args.length === 0) {
    return { ok: true, command: { type: 'init' } }
  }
  if ((args[0] === '-b' || args[0] === '--initial-branch') && args[1] !== undefined) {
    return { ok: true, command: { type: 'init', initialBranchName: args[1] } }
  }
  return { ok: false, error: 'Usage: git init [-b <branch-name>]' }
}

function parseAdd(args: string[]): ParseResult {
  if (args.length === 0) {
    return { ok: false, error: 'Usage: git add <file>... (or "git add .")' }
  }
  return { ok: true, command: { type: 'add', filePaths: args } }
}

function parseRestore(args: string[]): ParseResult {
  if (args.length === 0 || (args[0] === '--staged' && args.length === 1)) {
    return { ok: false, error: 'Usage: git restore --staged <file>...' }
  }
  if (args[0] !== '--staged') {
    return {
      ok: false,
      error:
        "git restore without --staged discards your uncommitted file changes and can't be undone — this game doesn't support it. To unstage a file, use: git restore --staged <file>",
    }
  }
  return { ok: true, command: { type: 'restore', filePaths: args.slice(1) } }
}

function parseCommit(args: string[]): ParseResult {
  const amendIndex = args.indexOf('--amend')
  if (amendIndex !== -1) {
    const rest = [...args.slice(0, amendIndex), ...args.slice(amendIndex + 1)]
    const flagIndex = rest.indexOf('-m')
    if (flagIndex === -1) {
      return { ok: true, command: { type: 'commit-amend' } }
    }
    const message = rest[flagIndex + 1]
    if (message === undefined || message.trim().length === 0) {
      return {
        ok: false,
        error: 'Commit message cannot be empty. Usage: git commit --amend [-m "<message>"]',
      }
    }
    return { ok: true, command: { type: 'commit-amend', message } }
  }

  const flagIndex = args.indexOf('-m')
  if (flagIndex === -1) {
    return { ok: false, error: 'Usage: git commit -m "<message>"' }
  }
  const message = args[flagIndex + 1]
  if (message === undefined || message.trim().length === 0) {
    return {
      ok: false,
      error: 'Commit message cannot be empty. Usage: git commit -m "<message>"',
    }
  }
  return { ok: true, command: { type: 'commit', message } }
}

function parseBranch(args: string[]): ParseResult {
  if (args.length === 0) return { ok: true, command: { type: 'branch' } }
  if ((args[0] === '-d' || args[0] === '-D') && args.length === 2) {
    return { ok: true, command: { type: 'branch-delete', branchName: args[1] } }
  }
  if (args[0] === '-m' && args.length === 3) {
    return {
      ok: true,
      command: { type: 'branch-rename', oldName: args[1], newName: args[2] },
    }
  }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'branch', branchName: args[0] } }
  }
  return {
    ok: false,
    error: 'Usage: git branch [<branch-name>] | git branch -d|-D <branch-name> | git branch -m <old-name> <new-name>',
  }
}

function parseCheckout(args: string[]): ParseResult {
  if (args[0] === '-b' && args.length === 2) {
    return { ok: true, command: { type: 'checkout', target: args[1], createBranch: true } }
  }
  if ((args[0] === '--ours' || args[0] === '--theirs') && args.length >= 2) {
    return {
      ok: true,
      command: {
        type: 'checkout-side',
        side: args[0] === '--ours' ? 'ours' : 'theirs',
        filePaths: args.slice(1),
      },
    }
  }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'checkout', target: args[0], createBranch: false } }
  }
  return {
    ok: false,
    error:
      'Usage: git checkout <branch-or-commit> | git checkout -b <new-branch> | git checkout --ours|--theirs <file>...',
  }
}

function parseSwitch(args: string[]): ParseResult {
  if (args[0] === '-c' && args.length === 2) {
    return { ok: true, command: { type: 'checkout', target: args[1], createBranch: true } }
  }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'checkout', target: args[0], createBranch: false } }
  }
  return { ok: false, error: 'Usage: git switch <branch> | git switch -c <new-branch>' }
}

function parseMerge(args: string[]): ParseResult {
  if (args.length === 1 && args[0] === '--abort') {
    return { ok: true, command: { type: 'merge-abort' } }
  }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'merge', branchName: args[0] } }
  }
  return { ok: false, error: 'Usage: git merge <branch> (or git merge --abort)' }
}

function parseRemote(args: string[]): ParseResult {
  if (args.length === 0) return { ok: true, command: { type: 'remote' } }
  if (args[0] === 'add' && (args.length === 2 || args.length === 3)) {
    return { ok: true, command: { type: 'remote', addName: args[1] } }
  }
  return { ok: false, error: 'Usage: git remote (or git remote add <name> [url])' }
}

function parseClone(args: string[]): ParseResult {
  if (args.length <= 1) return { ok: true, command: { type: 'clone' } }
  return { ok: false, error: 'Usage: git clone [url]' }
}

function parseFetch(args: string[]): ParseResult {
  if (args.length === 0 || (args.length === 1 && args[0] === 'origin')) {
    return { ok: true, command: { type: 'fetch' } }
  }
  return { ok: false, error: 'Usage: git fetch [origin] — origin is the only remote here' }
}

function parsePush(args: string[]): ParseResult {
  if (args.length === 0) return { ok: true, command: { type: 'push' } }
  if (args[0] === 'origin' && args.length === 1) return { ok: true, command: { type: 'push' } }
  if (args[0] === 'origin' && args[1] === '--delete' && args[2] !== undefined && args.length === 3) {
    return { ok: true, command: { type: 'push-delete', branchName: args[2] } }
  }
  if (args[0] === 'origin' && args[1] === '--delete' && args.length === 2) {
    return {
      ok: false,
      error: 'Usage: git push [origin [branch]] | git push origin --delete <branch>',
    }
  }
  if (args[0] === '--delete' && args[1] !== undefined && args.length === 2) {
    return { ok: true, command: { type: 'push-delete', branchName: args[1] } }
  }
  if (args[0] === 'origin' && args.length === 2) {
    return { ok: true, command: { type: 'push', branchName: args[1] } }
  }
  return {
    ok: false,
    error: 'Usage: git push [origin [branch]] | git push origin --delete <branch>',
  }
}

function parsePull(args: string[]): ParseResult {
  if (args.length === 0 || (args.length === 1 && args[0] === 'origin')) {
    return { ok: true, command: { type: 'pull' } }
  }
  return { ok: false, error: 'Usage: git pull [origin] — origin is the only remote here' }
}

function parseTag(args: string[]): ParseResult {
  if (args.length === 0) return { ok: true, command: { type: 'tag' } }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'tag', tagName: args[0] } }
  }
  return { ok: false, error: 'Usage: git tag [<tag-name>]' }
}

function parseReset(args: string[]): ParseResult {
  const usageError: ParseResult = {
    ok: false,
    error: 'Usage: git reset [--soft|--mixed|--hard] <target>',
  }
  if (args.length === 0) return usageError

  const flagArg = args[0]
  const isFlag = flagArg === '--soft' || flagArg === '--mixed' || flagArg === '--hard'
  const mode: 'soft' | 'mixed' | 'hard' = isFlag
    ? (flagArg.slice(2) as 'soft' | 'mixed' | 'hard')
    : 'mixed'
  const remaining = isFlag ? args.slice(1) : args

  if (remaining.length !== 1 || (isFlag === false && flagArg.startsWith('-'))) {
    return usageError
  }

  return { ok: true, command: { type: 'reset', target: remaining[0], mode } }
}

function parseRevert(args: string[]): ParseResult {
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'revert', target: args[0] } }
  }
  return { ok: false, error: 'Usage: git revert <target>' }
}

function parseCherryPick(args: string[]): ParseResult {
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'cherry-pick', target: args[0] } }
  }
  return { ok: false, error: 'Usage: git cherry-pick <target>' }
}

function parseNoArgCommand(
  subcommand: 'status' | 'log' | 'diff',
  args: string[],
): ParseResult {
  if (args.length > 0) {
    return { ok: false, error: `"git ${subcommand}" doesn't take any arguments yet.` }
  }
  return { ok: true, command: { type: subcommand } }
}

export function parseCommand(
  input: string,
  supportedCommands: ReadonlySet<SupportedCommandName> = ALL_SUPPORTED_COMMANDS,
): ParseResult {
  const tokens = tokenize(input.trim())

  if (tokens.length === 0) {
    return { ok: false, error: 'Type a git command, e.g. "git status".' }
  }
  if (tokens[0] !== 'git') {
    return {
      ok: false,
      error: `Unknown command "${tokens[0]}". Commands must start with "git".`,
    }
  }

  const subcommand = tokens[1]
  if (subcommand === undefined) {
    return { ok: false, error: 'Missing a git subcommand, e.g. "git status".' }
  }
  if (!isKnownCommandName(subcommand)) {
    return { ok: false, error: `Unknown git command "${subcommand}".` }
  }
  if (!supportedCommands.has(subcommand)) {
    return { ok: false, error: `"git ${subcommand}" isn't unlocked yet.` }
  }

  const args = tokens.slice(2)
  switch (subcommand) {
    case 'init':
      return parseInit(args)
    case 'add':
      return parseAdd(args)
    case 'restore':
      return parseRestore(args)
    case 'commit':
      return parseCommit(args)
    case 'status':
    case 'log':
    case 'diff':
      return parseNoArgCommand(subcommand, args)
    case 'branch':
      return parseBranch(args)
    case 'checkout':
      return parseCheckout(args)
    case 'switch':
      return parseSwitch(args)
    case 'merge':
      return parseMerge(args)
    case 'remote':
      return parseRemote(args)
    case 'clone':
      return parseClone(args)
    case 'fetch':
      return parseFetch(args)
    case 'push':
      return parsePush(args)
    case 'pull':
      return parsePull(args)
    case 'tag':
      return parseTag(args)
    case 'reset':
      return parseReset(args)
    case 'revert':
      return parseRevert(args)
    case 'cherry-pick':
      return parseCherryPick(args)
  }
}
