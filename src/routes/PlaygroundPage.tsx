import { useId, useState } from 'react'
import CommandReferenceList from '../components/CommandReference/CommandReferenceList'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import FileExplorer from '../components/FileExplorer/FileExplorer'
import MobileTabs from '../components/MobileTabs/MobileTabs'
import ResizablePanels from '../components/ResizablePanels/ResizablePanels'
import Terminal from '../components/Terminal/Terminal'
import { useIsMobile } from '../hooks/useIsMobile'
import { createEmptyRepo } from '../git-engine'
import type { FileTree, RepoState } from '../git-engine'
import { getCommandReferenceByUnit } from '../lesson-content'
import './PlaygroundPage.css'

const OPEN_REFERENCE_SECTIONS = ['unit-1a']

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>({
    ...createEmptyRepo(),
    initialized: false,
  })
  const [resetCount, setResetCount] = useState(0)
  const [showCommands, setShowCommands] = useState(false)
  const commandsId = useId()
  const isMobile = useIsMobile()

  function handleReset() {
    setRepoState({ ...createEmptyRepo(), initialized: false })
    setResetCount((count) => count + 1)
  }

  function handleWorkingDirectoryChange(next: FileTree) {
    setRepoState((previous) => ({ ...previous, workingDirectory: next }))
  }

  const topbar = (
    <header className="playground-page-topbar">
      <h1>Playground</h1>
      <div className="playground-page-actions">
        {!isMobile && (
          <button
            type="button"
            className="btn btn-secondary"
            aria-expanded={showCommands}
            aria-controls={commandsId}
            onClick={() => setShowCommands((shown) => !shown)}
          >
            {showCommands ? 'Hide commands' : 'Show commands'}
          </button>
        )}
        <button
          type="button"
          className="btn btn-secondary playground-reset-button"
          onClick={handleReset}
        >
          Reset
        </button>
      </div>
    </header>
  )

  const explorerElement = (
    <FileExplorer
      key={`explorer-${resetCount}`}
      workingDirectory={repoState.workingDirectory}
      onWorkingDirectoryChange={handleWorkingDirectoryChange}
    />
  )

  const terminalElement = (
    <Terminal
      key={`terminal-${resetCount}`}
      repoState={repoState}
      onRepoStateChange={setRepoState}
      showCommandAccents={false}
    />
  )

  const graphElement = (
    <div className="playground-graph">
      <CommitGraph repoState={repoState} interactive />
    </div>
  )

  const commandsElement = (
    <CommandReferenceList
      groups={getCommandReferenceByUnit()}
      openSections={OPEN_REFERENCE_SECTIONS}
    />
  )

  if (isMobile) {
    return (
      <section className="playground-page playground-page-mobile">
        {topbar}
        <MobileTabs
          defaultTabId="workspace"
          tabs={[
            {
              id: 'workspace',
              label: 'Workspace',
              content: (
                <div className="playground-workspace-mobile">
                  <div className="playground-workspace-mobile-explorer">{explorerElement}</div>
                  <div className="playground-workspace-mobile-terminal">{terminalElement}</div>
                </div>
              ),
            },
            { id: 'graph', label: 'Graph', content: graphElement },
            {
              id: 'commands',
              label: 'Commands',
              content: <div className="playground-commands-mobile">{commandsElement}</div>,
            },
          ]}
        />
      </section>
    )
  }

  return (
    <section className="playground-page">
      {topbar}
      <div className="playground-body">
        <aside
          id={commandsId}
          className="playground-commands"
          aria-label="Command reference"
          hidden={!showCommands}
        >
          {commandsElement}
        </aside>
        <ResizablePanels
          dividerLabel="Resize explorer/terminal and commit graph columns"
          defaultFirstPercent={70}
          minFirstPercent={65}
          first={
            <div className="playground-terminal">
              <ResizablePanels
                orientation="vertical"
                dividerLabel="Resize file explorer and terminal rows"
                defaultFirstPercent={35}
                first={explorerElement}
                second={terminalElement}
              />
            </div>
          }
          second={graphElement}
        />
      </div>
    </section>
  )
}

export default PlaygroundPage
