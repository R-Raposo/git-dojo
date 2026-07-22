import { useState } from 'react'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import Terminal from '../components/Terminal/Terminal'
import WorkingDirectoryEditor from '../components/WorkingDirectoryEditor/WorkingDirectoryEditor'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'
import './PlaygroundPage.css'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())
  const [resetCount, setResetCount] = useState(0)

  function handleReset() {
    setRepoState(createEmptyRepo())
    setResetCount((count) => count + 1)
  }

  function handleWriteFile(path: string, content: string) {
    setRepoState((previous) => ({
      ...previous,
      workingDirectory: { ...previous.workingDirectory, [path]: content },
    }))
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
      <div className="playground-editor">
        <WorkingDirectoryEditor
          key={`editor-${resetCount}`}
          onWriteFile={handleWriteFile}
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
