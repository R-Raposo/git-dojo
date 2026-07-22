import { Link } from 'react-router-dom'
import { WORLDS } from '../lesson-content'
import { getProgress } from '../progress'
import './WorldListPage.css'

function WorldListPage() {
  const completedLessonIds = getProgress().completedLessonIds

  return (
    <section className="world-list-page">
      <h1>Worlds</h1>
      {WORLDS.map((world) => (
        <section key={world.id} className="world-card">
          <h2>{world.title}</h2>
          <p>{world.tagline}</p>
          {world.lessons.length === 0 ? (
            <p>No lessons yet.</p>
          ) : (
            <ul className="world-card-lessons">
              {world.lessons.map((lesson, index) => {
                const completed = completedLessonIds.includes(lesson.id)
                return (
                  <li
                    key={lesson.id}
                    className={
                      completed
                        ? 'world-lesson world-lesson-completed'
                        : 'world-lesson'
                    }
                  >
                    <Link
                      to={`/world/${world.id}/lesson/${lesson.id}`}
                      className="world-lesson-link"
                    >
                      <span className="world-lesson-badge" aria-hidden="true">
                        {completed ? '✓' : index + 1}
                      </span>
                      <span className="world-lesson-title">
                        {lesson.title}
                      </span>
                    </Link>
                    {completed && (
                      <span className="sr-only">completed</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ))}
      <p className="world-list-dev-link">
        <Link to="/playground">Playground (dev)</Link>
      </p>
      {import.meta.env.DEV && (
        <p className="world-list-dev-link">
          <Link to="/dev/commit-graph">Commit Graph Gallery (dev)</Link>
        </p>
      )}
    </section>
  )
}

export default WorldListPage
