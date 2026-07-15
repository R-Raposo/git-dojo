import { useState } from 'react'
import Terminal from '../components/Terminal/Terminal'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())

  return (
    <section>
      <h1>Playground</h1>
      <p>
        Dev sandbox: type git commands below and inspect the resulting repo
        state. Nothing here is persisted.
      </p>
      <button type="button" onClick={() => setRepoState(createEmptyRepo())}>
        Reset
      </button>
      <Terminal repoState={repoState} onRepoStateChange={setRepoState} />
      <pre data-testid="repo-state-panel">
        {JSON.stringify(repoState, null, 2)}
      </pre>
    </section>
  )
}

export default PlaygroundPage
