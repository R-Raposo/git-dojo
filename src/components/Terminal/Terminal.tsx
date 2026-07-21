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
  const [submittedCommands, setSubmittedCommands] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState<number | null>(null)
  const [draftInput, setDraftInput] = useState('')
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
    setHistory((previous) => [
      ...previous,
      { id: crypto.randomUUID(), input: trimmed, output, isError: false },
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
