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
}

interface HistoryEntry {
  id: string
  input: string
  output: string[]
  isError: boolean
}

const DEFAULT_SUPPORTED_COMMANDS = new Set<SupportedCommandName>(
  SUPPORTED_COMMAND_NAMES,
)

function Terminal({
  repoState,
  onRepoStateChange,
  supportedCommands = DEFAULT_SUPPORTED_COMMANDS,
  onCommandExecuted,
}: TerminalProps) {
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [inputValue, setInputValue] = useState('')
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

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
        },
      ])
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
    setHistory((previous) => [
      ...previous,
      { id: crypto.randomUUID(), input: trimmed, output, isError: false },
    ])
    setInputValue('')
  }

  return (
    <div className="terminal">
      <div>
        {history.map((entry) => (
          <div key={entry.id}>
            <div className="terminal-line terminal-prompt">
              <span className="terminal-prompt-marker">$</span>
              {entry.input}
            </div>
            {entry.output.map((line, index) => (
              <div
                key={index}
                className={
                  entry.isError
                    ? 'terminal-line terminal-error'
                    : 'terminal-line'
                }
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
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </form>
    </div>
  )
}

export default Terminal
