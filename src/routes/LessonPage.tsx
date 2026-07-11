import { Link, useParams } from 'react-router-dom'

function LessonPage() {
  const { worldId, lessonId } = useParams<{
    worldId: string
    lessonId: string
  }>()

  return (
    <section>
      <h1>Lesson placeholder</h1>
      <p>
        World {worldId}, lesson {lessonId}. Lesson content is not implemented
        yet.
      </p>
      <Link to="/">Back to worlds</Link>
    </section>
  )
}

export default LessonPage
