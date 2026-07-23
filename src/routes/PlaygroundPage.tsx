import { useState } from 'react'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import FileExplorer from '../components/FileExplorer/FileExplorer'
import Terminal from '../components/Terminal/Terminal'
import { createEmptyRepo } from '../git-engine'
import type { FileTree, RepoState } from '../git-engine'
import './PlaygroundPage.css'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())
  const [resetCount, setResetCount] = useState(0)

  function handleReset() {
    setRepoState(createEmptyRepo())
    setResetCount((count) => count + 1)
  }

  function handleWorkingDirectoryChange(next: FileTree) {
    setRepoState((previous) => ({ ...previous, workingDirectory: next }))
  }

  return (
    <section className="playground-page">
      <h1>Playground</h1>
      <p>
        Sandbox: type git commands below and inspect the resulting repo
        state. Nothing here is persisted.
      </p>
      <button
        type="button"
        className="btn btn-secondary playground-reset-button"
        onClick={handleReset}
      >
        Reset
      </button>
      <div className="playground-explorer">
        <FileExplorer
          key={`explorer-${resetCount}`}
          workingDirectory={repoState.workingDirectory}
          onWorkingDirectoryChange={handleWorkingDirectoryChange}
        />
      </div>
      <div className="playground-workspace">
        <Terminal
          key={`terminal-${resetCount}`}
          repoState={repoState}
          onRepoStateChange={setRepoState}
          showCommandAccents={false}
        />
        <CommitGraph repoState={repoState} />
      </div>
      <pre className="playground-repo-state" data-testid="repo-state-panel">
        {JSON.stringify(repoState, null, 2)}
      </pre>
    </section>
  )
}

export default PlaygroundPage
