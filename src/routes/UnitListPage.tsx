import { Link } from 'react-router-dom'
import { UNITS } from '../lesson-content'
import type { ConceptLesson, Unit } from '../lesson-content'
import { getProgress } from '../progress'
import './UnitListPage.css'

interface LessonStopProps {
  lesson: ConceptLesson
  completed: boolean
  isNext: boolean
}

function LessonStop({ lesson, completed, isNext }: LessonStopProps) {
  const titleId = `lesson-title-${lesson.id}`
  const summaryId = `lesson-summary-${lesson.id}`
  const state = completed ? 'completed' : isNext ? 'next' : 'todo'

  return (
    <li className={`lesson-stop lesson-stop-${state}`}>
      <Link
        to={`/learn/${lesson.id}`}
        className="lesson-stop-link"
        aria-labelledby={titleId}
        aria-describedby={lesson.summary && summaryId}
        aria-current={isNext ? 'step' : undefined}
      >
        <span className="lesson-stop-dot" aria-hidden="true">
          {completed && '✓'}
        </span>
        <span className="lesson-stop-heading">
          <span id={titleId} className="lesson-stop-title">
            {lesson.title}
          </span>
          {isNext && <span className="lesson-stop-badge">Next</span>}
        </span>
        {lesson.summary && (
          <span id={summaryId} className="lesson-stop-summary">
            {lesson.summary}
          </span>
        )}
      </Link>
      {completed && <span className="sr-only">completed</span>}
    </li>
  )
}

interface UnitPathProps {
  unit: Unit
  completedLessonIds: string[]
  nextLessonId?: string
}

function UnitPath({ unit, completedLessonIds, nextLessonId }: UnitPathProps) {
  const completedCount = unit.lessons.filter((lesson) =>
    completedLessonIds.includes(lesson.id),
  ).length

  return (
    <section className="unit-path">
      <div className="unit-path-header">
        <h2>{unit.title}</h2>
        {unit.lessons.length > 0 && (
          <span className="unit-path-count">
            <span aria-hidden="true">
              {completedCount}/{unit.lessons.length}
            </span>
            <span className="sr-only">
              {completedCount} of {unit.lessons.length} lessons done
            </span>
          </span>
        )}
      </div>
      <p className="unit-path-tagline">{unit.tagline}</p>
      {unit.lessons.length === 0 ? (
        <p>No lessons yet.</p>
      ) : (
        <ol className="unit-path-lessons">
          {unit.lessons.map((lesson) => (
            <LessonStop
              key={lesson.id}
              lesson={lesson}
              completed={completedLessonIds.includes(lesson.id)}
              isNext={lesson.id === nextLessonId}
            />
          ))}
        </ol>
      )}
    </section>
  )
}

function UnitListPage() {
  const { completedLessonIds } = getProgress()
  const lessons = UNITS.flatMap((unit) => unit.lessons)
  const completedCount = lessons.filter((lesson) =>
    completedLessonIds.includes(lesson.id),
  ).length
  const nextLesson = lessons.find(
    (lesson) => !completedLessonIds.includes(lesson.id),
  )

  return (
    <div className="unit-list-page">
      <header className="unit-list-header">
        <div>
          <h1>Learn Git</h1>
          <p className="unit-list-progress">
            {nextLesson
              ? `${completedCount} of ${lessons.length} lessons complete`
              : `All ${lessons.length} lessons complete. Revisit any of them below.`}
          </p>
        </div>
        {nextLesson && (
          <Link to={`/learn/${nextLesson.id}`} className="btn btn-primary">
            {`${completedCount === 0 ? 'Start' : 'Continue'}: ${nextLesson.title}`}
          </Link>
        )}
      </header>
      <div className="unit-paths">
        {UNITS.map((unit) => (
          <UnitPath
            key={unit.id}
            unit={unit}
            completedLessonIds={completedLessonIds}
            nextLessonId={nextLesson?.id}
          />
        ))}
      </div>
      {import.meta.env.DEV && (
        <p className="unit-list-dev-link">
          <Link to="/dev/commit-graph">Commit Graph Gallery (dev)</Link>
        </p>
      )}
    </div>
  )
}

export default UnitListPage
