import { useEffect, useId, useRef, useState } from 'react'
import {
  executeCommand,
  parseCommand,
  SUPPORTED_COMMAND_NAMES,
} from '../../command-parser'
import type { ExecuteResult, ParsedCommand, SupportedCommandName } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import './Terminal.css'

interface TerminalProps {
  repoState: RepoState
  onRepoStateChange: (next: RepoState) => void
  supportedCommands?: ReadonlySet<SupportedCommandName>
  onCommandExecuted?: (command: ParsedCommand, result: ExecuteResult) => void
  showCommandAccents?: boolean
}

interface HistoryEntry {
  id: string
  input: string
  output: string[]
  isError: boolean
  accentClass: string
}

const DEFAULT_SUPPORTED_COMMANDS = new Set<SupportedCommandName>(
  SUPPORTED_COMMAND_NAMES,
)

// Not an exhaustive switch, so TypeScript can't flag this set going stale
// when ParsedCommand gains a variant — update it by hand alongside any new
// command type that should carry an accent (see also GROWTH_ACCENT_COMMANDS).
const DOCK_ACCENT_COMMANDS = new Set<ParsedCommand['type']>([
  'add',
  'restore',
  'commit',
  'commit-amend',
  'remote',
  'clone',
  'fetch',
  'push',
  'push-delete',
  'pull',
])

const GROWTH_ACCENT_COMMANDS = new Set<ParsedCommand['type']>([
  'init',
  'branch',
  'checkout',
  'checkout-side',
])

// branch-delete/branch-rename are intentionally left unaccented: like
// merge/merge-abort, they're branch-lifecycle-adjacent but administrative
// (removing/relabeling) rather than "growth" (creating/extending), so
// neither accent set fits. push-delete is different: it's a remote-sync
// operation (mutates origin's branches + remoteTrackingBranches, same as
// push/pull/fetch/clone) rather than a local-branch-lifecycle one, so it
// belongs in DOCK_ACCENT_COMMANDS alongside push despite also being a
// deletion.

function accentClassForCommand(commandType: ParsedCommand['type']): string {
  if (DOCK_ACCENT_COMMANDS.has(commandType)) return 'terminal-accent-dock'
  if (GROWTH_ACCENT_COMMANDS.has(commandType)) return 'terminal-accent-growth'
  return ''
}

function Terminal({
  repoState,
  onRepoStateChange,
  supportedCommands = DEFAULT_SUPPORTED_COMMANDS,
  onCommandExecuted,
  showCommandAccents = true,
}: TerminalProps) {
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [inputValue, setInputValue] = useState('')
  const [submittedCommands, setSubmittedCommands] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState<number | null>(null)
  const [draftInput, setDraftInput] = useState('')
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const historyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    const historyEl = historyRef.current
    if (!historyEl) return
    historyEl.scrollTop = historyEl.scrollHeight
  }, [history])

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = inputValue.trim()
    if (trimmed.length === 0) return

    const parseResult = parseCommand(trimmed, supportedCommands)
    if (!parseResult.ok) {
      setHistory((previous) => [
        ...previous,
        {
          id: crypto.randomUUID(),
          input: trimmed,
          output: [parseResult.error],
          isError: true,
          accentClass: '',
        },
      ])
      setSubmittedCommands((previous) => [...previous, trimmed])
      setHistoryIndex(null)
      setDraftInput('')
      setInputValue('')
      return
    }

    const { repoState: nextRepoState, output } = executeCommand(
      repoState,
      parseResult.command,
    )
    if (nextRepoState !== repoState) {
      onRepoStateChange(nextRepoState)
    }
    onCommandExecuted?.(parseResult.command, { repoState: nextRepoState, output })
    const accentClass = showCommandAccents
      ? accentClassForCommand(parseResult.command.type)
      : ''
    setHistory((previous) => [
      ...previous,
      {
        id: crypto.randomUUID(),
        input: trimmed,
        output,
        isError: false,
        accentClass,
      },
    ])
    setSubmittedCommands((previous) => [...previous, trimmed])
    setHistoryIndex(null)
    setDraftInput('')
    setInputValue('')
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    if (submittedCommands.length === 0) return
    event.preventDefault()

    if (event.key === 'ArrowUp') {
      const nextIndex =
        historyIndex === null
          ? submittedCommands.length - 1
          : Math.max(0, historyIndex - 1)
      if (historyIndex === null) {
        setDraftInput(inputValue)
      }
      setHistoryIndex(nextIndex)
      setInputValue(submittedCommands[nextIndex])
      return
    }

    // ArrowDown
    if (historyIndex === null) return
    const nextIndex = historyIndex + 1
    if (nextIndex >= submittedCommands.length) {
      setHistoryIndex(null)
      setInputValue(draftInput)
      return
    }
    setHistoryIndex(nextIndex)
    setInputValue(submittedCommands[nextIndex])
  }

  function handleTerminalClick() {
    if (window.getSelection()?.toString()) return
    inputRef.current?.focus()
  }

  return (
    <div className="terminal" onClick={handleTerminalClick}>
      <div className="terminal-history" ref={historyRef}>
        {history.map((entry) => (
          <div key={entry.id}>
            <div className="terminal-line terminal-prompt">
              <span className="terminal-prompt-marker">$</span>
              {entry.input}
            </div>
            {entry.output.map((line, index) => (
              <div
                key={index}
                className={[
                  'terminal-line',
                  entry.isError ? 'terminal-error' : entry.accentClass,
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {line}
              </div>
            ))}
          </div>
        ))}
      </div>
      <form className="terminal-input-row" onSubmit={handleSubmit}>
        <span className="terminal-prompt-marker">$</span>
        <label htmlFor={inputId} className="sr-only">
          git command input
        </label>
        <input
          ref={inputRef}
          id={inputId}
          value={inputValue}
          onChange={(event) => setInputValue(event.target.value)}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </form>
    </div>
  )
}

export default Terminal
