import { Link } from 'react-router-dom'
import { UNITS } from '../lesson-content'
import { getProgress } from '../progress'
import './UnitListPage.css'

/** Right-aligns a lesson's tooltip when it would run past the end of its row. */
function alignTooltip(item: HTMLLIElement) {
  const tooltip = item.querySelector<HTMLElement>('.unit-lesson-tooltip')
  const row = item.parentElement
  if (!tooltip || !row) return
  const overflows =
    item.getBoundingClientRect().left + tooltip.offsetWidth >
    row.getBoundingClientRect().right
  tooltip.classList.toggle('unit-lesson-tooltip-end', overflows)
}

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
                const tooltipId = `lesson-tooltip-${lesson.id}`
                return (
                  <li
                    key={lesson.id}
                    onMouseEnter={(event) => alignTooltip(event.currentTarget)}
                    onFocus={(event) => alignTooltip(event.currentTarget)}
                    className={
                      completed
                        ? 'unit-lesson unit-lesson-completed'
                        : 'unit-lesson'
                    }
                  >
                    <Link
                      to={`/learn/${lesson.id}`}
                      className="unit-lesson-link"
                      aria-describedby={lesson.summary && tooltipId}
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
                    {lesson.summary && (
                      <span
                        role="tooltip"
                        id={tooltipId}
                        className="unit-lesson-tooltip"
                      >
                        {lesson.summary}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ))}
      {import.meta.env.DEV && (
        <p className="unit-list-dev-link">
          <Link to="/dev/commit-graph">Commit Graph Gallery (dev)</Link>
        </p>
      )}
    </section>
  )
}

export default UnitListPage
