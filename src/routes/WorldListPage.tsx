import { Link } from 'react-router-dom'

function WorldListPage() {
  return (
    <section>
      <h1>Worlds</h1>
      <p>World content is not implemented yet.</p>
      <Link to="/world/1/lesson/1">Open a placeholder lesson</Link>
      <p>
        <Link to="/playground">Playground (dev)</Link>
      </p>
    </section>
  )
}

export default WorldListPage
