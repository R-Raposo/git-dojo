import { Link } from 'react-router-dom'
import { WORLDS } from '../lesson-content'
import { getProgress } from '../progress'

function WorldListPage() {
  const completedLessonIds = getProgress().completedLessonIds

  return (
    <section>
      <h1>Worlds</h1>
      {WORLDS.map((world) => (
        <section key={world.id}>
          <h2>{world.title}</h2>
          <p>{world.tagline}</p>
          {world.lessons.length === 0 ? (
            <p>No lessons yet.</p>
          ) : (
            <ul>
              {world.lessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link to={`/world/${world.id}/lesson/${lesson.id}`}>
                    {lesson.title}
                  </Link>
                  {completedLessonIds.includes(lesson.id) && (
                    <span>
                      {' ✓'}
                      <span className="sr-only">completed</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <p>
        <Link to="/playground">Playground (dev)</Link>
      </p>
      {import.meta.env.DEV && (
        <p>
          <Link to="/dev/commit-graph">Commit Graph Gallery (dev)</Link>
        </p>
      )}
    </section>
  )
}

export default WorldListPage
