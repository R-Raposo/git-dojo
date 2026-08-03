import { useState } from 'react'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import FileExplorer from '../components/FileExplorer/FileExplorer'
import ResizablePanels from '../components/ResizablePanels/ResizablePanels'
import Terminal from '../components/Terminal/Terminal'
import { createEmptyRepo } from '../git-engine'
import type { FileTree, RepoState } from '../git-engine'
import './PlaygroundPage.css'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>({
    ...createEmptyRepo(),
    initialized: false,
  })
  const [resetCount, setResetCount] = useState(0)

  function handleReset() {
    setRepoState({ ...createEmptyRepo(), initialized: false })
    setResetCount((count) => count + 1)
  }

  function handleWorkingDirectoryChange(next: FileTree) {
    setRepoState((previous) => ({ ...previous, workingDirectory: next }))
  }

  return (
    <section className="playground-page">
      <header className="playground-page-topbar">
        <h1>Playground</h1>
        <button
          type="button"
          className="btn btn-secondary playground-reset-button"
          onClick={handleReset}
        >
          Reset
        </button>
      </header>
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
              first={
                <FileExplorer
                  key={`explorer-${resetCount}`}
                  workingDirectory={repoState.workingDirectory}
                  onWorkingDirectoryChange={handleWorkingDirectoryChange}
                />
              }
              second={
                <Terminal
                  key={`terminal-${resetCount}`}
                  repoState={repoState}
                  onRepoStateChange={setRepoState}
                  showCommandAccents={false}
                />
              }
            />
          </div>
        }
        second={
          <div className="playground-graph">
            <CommitGraph repoState={repoState} interactive />
          </div>
        }
      />
    </section>
  )
}

export default PlaygroundPage
