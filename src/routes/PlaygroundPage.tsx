import { useState } from 'react'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import Terminal from '../components/Terminal/Terminal'
import WorkingDirectoryEditor from '../components/WorkingDirectoryEditor/WorkingDirectoryEditor'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'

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
    <section>
      <h1>Playground</h1>
      <p>
        Dev sandbox: type git commands below and inspect the resulting repo
        state. Nothing here is persisted.
      </p>
      <button type="button" onClick={handleReset}>
        Reset
      </button>
      <WorkingDirectoryEditor
        key={`editor-${resetCount}`}
        onWriteFile={handleWriteFile}
      />
      <Terminal
        key={`terminal-${resetCount}`}
        repoState={repoState}
        onRepoStateChange={setRepoState}
      />
      <CommitGraph repoState={repoState} />
      <pre data-testid="repo-state-panel">
        {JSON.stringify(repoState, null, 2)}
      </pre>
    </section>
  )
}

export default PlaygroundPage
