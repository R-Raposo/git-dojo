import { Link } from 'react-router-dom'
import { UNITS } from '../lesson-content'
import { getProgress } from '../progress'
import './UnitListPage.css'

function UnitListPage() {
  const completedLessonIds = getProgress().completedLessonIds

  return (
    <section className="unit-list-page">
      <h1>Units</h1>
      {UNITS.map((unit) => (
        <section key={unit.id} className="unit-card">
          <h2>{unit.title}</h2>
          <p>{unit.tagline}</p>
          {unit.lessons.length === 0 ? (
            <p>No lessons yet.</p>
          ) : (
            <ul className="unit-card-lessons">
              {unit.lessons.map((lesson, index) => {
                const completed = completedLessonIds.includes(lesson.id)
                return (
                  <li
                    key={lesson.id}
                    className={
                      completed
                        ? 'unit-lesson unit-lesson-completed'
                        : 'unit-lesson'
                    }
                  >
                    <Link
                      to={`/world/${unit.id}/lesson/${lesson.id}`}
                      className="unit-lesson-link"
                    >
                      <span className="unit-lesson-badge" aria-hidden="true">
                        {completed ? '✓' : index + 1}
                      </span>
                      <span className="unit-lesson-title">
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
      <p className="unit-list-dev-link">
        <Link to="/playground">Playground (dev)</Link>
      </p>
      {import.meta.env.DEV && (
        <p className="unit-list-dev-link">
          <Link to="/dev/commit-graph">Commit Graph Gallery (dev)</Link>
        </p>
      )}
    </section>
  )
}

export default UnitListPage
