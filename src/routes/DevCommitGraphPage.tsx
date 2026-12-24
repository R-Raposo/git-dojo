import InspectableCommitGraph from '../components/InspectableCommitGraph/InspectableCommitGraph'
import { DEV_COMMIT_GRAPH_FIXTURES } from './devCommitGraphFixtures'
import './DevCommitGraphPage.css'

function DevCommitGraphPage() {
  return (
    <section>
      <h1>Commit Graph Gallery (dev)</h1>
      <p>
        Dev-only gallery of hand-authored repo shapes, for eyeballing
        CommitGraph layout changes across a range of structures at once.
      </p>
      <div className="dev-commit-graph-grid">
        {DEV_COMMIT_GRAPH_FIXTURES.map((fixture) => (
          <section key={fixture.id}>
            <h2>{fixture.title}</h2>
            <p>{fixture.description}</p>
            <InspectableCommitGraph repoState={fixture.repoState} />
          </section>
        ))}
      </div>
    </section>
  )
}

export default DevCommitGraphPage
